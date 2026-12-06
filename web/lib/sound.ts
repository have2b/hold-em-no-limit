// Sound effects synthesised with Web Audio: no audio files, so no licensing questions.
// Mute preference is kept in localStorage.

const MUTE_KEY = 'holdem:muted';
let ctx: AudioContext | null = null;

export const sound = {
	get muted(): boolean {
		return localStorage.getItem(MUTE_KEY) === '1';
	},
	set muted(v: boolean) {
		localStorage.setItem(MUTE_KEY, v ? '1' : '0');
	},
	play(name: SoundName): void {
		if (this.muted) return;
		try {
			ctx ??= new AudioContext();
			if (ctx.state === 'suspended') void ctx.resume();
			SOUNDS[name](ctx);
		} catch {
			// audio unavailable: ignore
		}
	}
};

export type SoundName = 'deal' | 'check' | 'chip' | 'fold' | 'turn';

function tone(
	ac: AudioContext,
	freq: number,
	start: number,
	dur: number,
	type: OscillatorType,
	vol = 0.15
) {
	const osc = ac.createOscillator();
	const gain = ac.createGain();
	osc.type = type;
	osc.frequency.value = freq;
	gain.gain.setValueAtTime(vol, ac.currentTime + start);
	gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
	osc.connect(gain).connect(ac.destination);
	osc.start(ac.currentTime + start);
	osc.stop(ac.currentTime + start + dur);
}

function noise(ac: AudioContext, dur: number, filterFreq: number, vol = 0.2) {
	const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
	const data = buf.getChannelData(0);
	for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
	const src = ac.createBufferSource();
	src.buffer = buf;
	const filter = ac.createBiquadFilter();
	filter.type = 'bandpass';
	filter.frequency.value = filterFreq;
	const gain = ac.createGain();
	gain.gain.value = vol;
	src.connect(filter).connect(gain).connect(ac.destination);
	src.start();
}

const SOUNDS: Record<SoundName, (ac: AudioContext) => void> = {
	deal: (ac) => noise(ac, 0.08, 3000, 0.25),
	fold: (ac) => noise(ac, 0.18, 1200, 0.2),
	check: (ac) => {
		tone(ac, 140, 0, 0.08, 'sine', 0.35);
		tone(ac, 140, 0.12, 0.08, 'sine', 0.35);
	},
	chip: (ac) => {
		tone(ac, 2400, 0, 0.05, 'triangle', 0.12);
		tone(ac, 3100, 0.04, 0.05, 'triangle', 0.1);
	},
	turn: (ac) => {
		tone(ac, 660, 0, 0.12, 'sine');
		tone(ac, 880, 0.14, 0.16, 'sine');
	}
};
