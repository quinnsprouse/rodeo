function wholeNumber(name, value, maximum) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > maximum) {
    throw new Error(`--${name} must be a whole number between 1 and ${maximum}.`);
  }
  return number;
}

export function exploration(seed = "1248", steps = "12") {
  return {
    seed: wholeNumber("seed", seed, 4_294_967_295),
    steps: wholeNumber("steps", steps, 100),
  };
}
