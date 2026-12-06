// Animation durations that respect prefers-reduced-motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

export function ms(duration: number): number {
	return reduce.matches ? 0 : duration;
}
