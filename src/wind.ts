// Filtered noise only. Audio is created by a user gesture and released on mute.
export function wind() {
  const context = new AudioContext();
  const noise = context.createBuffer(1, context.sampleRate * 5, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const low = context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 480;
  low.Q.value = 0.55;
  const breeze = context.createOscillator();
  const variation = context.createGain();
  variation.gain.value = 220;
  breeze.frequency.value = 0.083;
  breeze.connect(variation).connect(low.frequency);
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(0.16, context.currentTime + 1);
  source.connect(low).connect(gain).connect(context.destination);
  source.start();
  breeze.start();
  return () => {
    gain.gain.setTargetAtTime(0, context.currentTime, 0.05);
    window.setTimeout(() => void context.close(), 320);
  };
}
