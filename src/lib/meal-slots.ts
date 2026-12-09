/**
 * Que tipo de lugar sugerir agora? Muda ao longo do dia:
 *
 *   02h–10h  café da manhã (cafeterias e padarias)
 *   10h–14h  almoço (restaurantes)
 *   14h–17h  café da tarde (cafeterias e padarias)
 *   17h–02h  jantar (restaurantes)
 *
 * De quarta a sábado, o jantar termina às 21h; das 21h às 2h entram bares e baladas.
 * Antes das 2h da manhã, a noite ainda é a do dia anterior (a madrugada de quinta é a noite de quarta).
 */
export type MealSlotKey = "breakfast" | "lunch" | "afternoon" | "dinner" | "nightlife";

export type MealSlot = { key: MealSlotKey; title: string; subtitle: string };

const SLOTS: Record<MealSlotKey, MealSlot> = {
  breakfast: { key: "breakfast", title: "Café da manhã por perto", subtitle: "Cafeterias e padarias para começar bem o dia." },
  lunch: { key: "lunch", title: "Hora do almoço", subtitle: "Restaurantes perto de você." },
  afternoon: { key: "afternoon", title: "Café da tarde", subtitle: "Cafeterias e padarias para a pausa da tarde." },
  dinner: { key: "dinner", title: "Jantar por perto", subtitle: "Restaurantes para a noite." },
  nightlife: { key: "nightlife", title: "Bares e baladas", subtitle: "Para a noite, de quarta a sábado." },
};

const WEDNESDAY = 3;
const SATURDAY = 6;

export function mealSlotFor(now: Date): MealSlot {
  const hour = now.getHours() + now.getMinutes() / 60;
  if (hour >= 2 && hour < 10) return SLOTS.breakfast;
  if (hour >= 10 && hour < 14) return SLOTS.lunch;
  if (hour >= 14 && hour < 17) return SLOTS.afternoon;

  // 17h até 2h: antes das 2h ainda vale o dia anterior (domingo = 0 … sábado = 6).
  const nightDay = hour < 2 ? (now.getDay() + 6) % 7 : now.getDay();
  const nightlifeDay = nightDay >= WEDNESDAY && nightDay <= SATURDAY;
  if (nightlifeDay && (hour >= 21 || hour < 2)) return SLOTS.nightlife;
  return SLOTS.dinner;
}
