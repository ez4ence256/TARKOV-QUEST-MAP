/** Efficacité estimée 0 à 6 d'une munition (pénétration `pen`) contre une classe d'armure : écart avec classe × 10, pas une simulation. */
export function ammoRating(pen: number, armorClass: number): number {
  const diff = pen - armorClass * 10;
  return diff >= 5 ? 6 : diff >= 0 ? 5 : diff >= -5 ? 4 : diff >= -10 ? 3 : diff >= -15 ? 2 : diff >= -20 ? 1 : 0;
}
