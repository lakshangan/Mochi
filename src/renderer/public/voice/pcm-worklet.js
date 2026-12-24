// Batches microphone samples into 32 ms frames (512 samples at 16 kHz).
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(512);
    this.used = 0;
  }

  process(inputs) {
    const channel = inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      this.frame[this.used++] = channel[i];
      if (this.used === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(512);
        this.used = 0;
      }
    }
    return true;
  }
}

registerProcessor('pcm-capture', PcmCapture);
