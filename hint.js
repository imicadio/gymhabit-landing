// Ta sama reguła co w aplikacji (lib/training/weight_hint.dart), gdy wyszły wszystkie powtórzenia.
export const step = (kg) => (kg < 10 ? 1 : 2.5);
export const today = (kg, reserve) => kg + step(kg) * (reserve >= 4 ? 2 : reserve >= 2 ? 1 : 0);

/** Talerze na jedną stronę gryfu 20 kg, od największego. */
export function platesFor(kg) {
  let left = (kg - 20) / 2;
  const out = [];
  for (const plate of [25, 20, 15, 10, 5, 2.5, 1.25]) while (left >= plate) { out.push(plate); left -= plate; }
  return out;
}
