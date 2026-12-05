import { float32ToPcm16Bytes, pcm16BytesToFloat32 } from '../domain/aiHelpers';
import {
  getLiveReconnectDelayMs,
  shouldReconnectLiveVoice,
} from '../domain/liveVoiceReconnect';

export type LiveVoiceStatus = 'idle' | 'connecting' | 'live' | 'error';

export interface LiveVoiceCallbacks {
  onStatusChange: (status: LiveVoiceStatus) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onTurnComplete: () => void;
  onWorkspaceUpdated: (summary: string) => void;
  onError: (message: string) => void;
  onSpeakingChange: (speaking: boolean) => void;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class LiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private closed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastToken = '';
  private lastTodayKey = '';
  private tokenProvider?: () => Promise<string>;
  private callbacks: LiveVoiceCallbacks;

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  async connect(
    token: string,
    todayKey: string,
    options?: { tokenProvider?: () => Promise<string> }
  ): Promise<void> {
    this.closed = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.lastToken = token;
    this.lastTodayKey = todayKey;
    this.tokenProvider = options?.tokenProvider;
    this.callbacks.onStatusChange('connecting');

    // Initialize 24kHz playback context inside user gesture
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.outputCtx = new AudioCtx({ sampleRate: 24000 });
    await this.outputCtx.resume();
    this.nextStartTime = this.outputCtx.currentTime;

    // Request microphone access at 16kHz
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.cleanup();
      this.callbacks.onStatusChange('error');
      this.callbacks.onError(
        'Microphone permission is required for Live Voice. Allow microphone access or type a message below.'
      );
      return;
    }

    this.openSocket(token, todayKey);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private openSocket(token: string, todayKey: string): void {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.closed) return;
      ws.send(JSON.stringify({ type: 'auth', token, todayKey }));
    };

    ws.onmessage = (event) => {
      if (this.closed) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        this.reconnectAttempts = 0;
        this.callbacks.onStatusChange('live');
        if (!this.inputCtx) {
          void this.startMicCapture();
        }
      } else if (msg.type === 'audio' && typeof msg.data === 'string') {
        this.enqueueAudioChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        this.stopPlaybackImmediately();
      } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onInputTranscript(msg.text);
      } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onOutputTranscript(msg.text);
      } else if (msg.type === 'turnComplete') {
        this.callbacks.onTurnComplete();
      } else if (msg.type === 'workspace_updated' && typeof msg.summary === 'string') {
        this.callbacks.onWorkspaceUpdated(msg.summary);
      } else if (msg.type === 'error' && typeof msg.message === 'string') {
        this.callbacks.onStatusChange('error');
        this.callbacks.onError(msg.message);
      } else if (msg.type === 'closed') {
        this.disconnect();
      }
    };

    ws.onerror = () => {
      if (this.closed) return;
      // onclose handles transient reconnection vs final error state
    };

    ws.onclose = (event) => {
      if (this.closed) return;
      if (
        shouldReconnectLiveVoice({
          closeCode: event.code,
          userInitiatedClose: this.closed,
          attempt: this.reconnectAttempts,
        })
      ) {
        const delayMs = getLiveReconnectDelayMs(this.reconnectAttempts);
        this.reconnectAttempts += 1;
        this.callbacks.onStatusChange('connecting');
        this.clearReconnectTimer();
        this.reconnectTimer = setTimeout(() => {
          if (this.closed) return;
          void (async () => {
            try {
              const freshToken = this.tokenProvider ? await this.tokenProvider() : this.lastToken;
              this.lastToken = freshToken;
              if (!this.closed) {
                this.openSocket(freshToken, this.lastTodayKey);
              }
            } catch {
              this.cleanup();
              this.callbacks.onStatusChange('error');
              this.callbacks.onError('Live Voice session disconnected. Tap to reconnect.');
            }
          })();
        }, delayMs);
        return;
      }

      this.cleanup();
      this.callbacks.onStatusChange('idle');
    };
  }

  private async startMicCapture(): Promise<void> {
    if (!this.mediaStream || this.closed) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    await this.inputCtx.resume();

    this.sourceNode = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.processorNode = this.inputCtx.createScriptProcessor(4096, 1, 1);
    this.processorNode.onaudioprocess = (event) => {
      if (this.closed || this.muted) return;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const inputData = event.inputBuffer.getChannelData(0);
      const pcmBytes = float32ToPcm16Bytes(inputData);
      this.ws.send(JSON.stringify({ type: 'audio', data: bytesToBase64(pcmBytes) }));
    };

    // Route through zero-gain sink so microphone never echoes locally
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;
    this.sourceNode.connect(this.processorNode);
    this.processorNode.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);
  }

  private enqueueAudioChunk(base64Pcm: string): void {
    if (!this.outputCtx || this.closed) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }
    const bytes = base64ToBytes(base64Pcm);
    const floatSamples = pcm16BytesToFloat32(bytes);
    if (floatSamples.length === 0) return;

    const buffer = this.outputCtx.createBuffer(1, floatSamples.length, 24000);
    buffer.getChannelData(0).set(floatSamples);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputCtx.destination);

    const startTime = Math.max(this.outputCtx.currentTime, this.nextStartTime);
    source.start(startTime);
    this.nextStartTime = startTime + buffer.duration;

    this.activeSources.add(source);
    this.callbacks.onSpeakingChange(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onSpeakingChange(false);
      }
    };
  }

  private stopPlaybackImmediately(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
    this.callbacks.onSpeakingChange(false);
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
  }

  sendText(text: string): void {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'text', text: clean }));
  }

  disconnect(): void {
    this.closed = true;
    this.clearReconnectTimer();
    this.cleanup();
    this.callbacks.onStatusChange('idle');
  }

  private cleanup(): void {
    this.clearReconnectTimer();
    this.stopPlaybackImmediately();

    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // Ignore
      }
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
