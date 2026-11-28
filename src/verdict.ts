export interface LaneOutcome {
  label: string;
  speed: number;
  water: number;
}

export interface Verdict {
  winner: string;
  headline: string;
  detail: string;
}

const GERUND: Record<string, string> = { Walk: 'Walking', Jog: 'Jogging', Sprint: 'Sprinting' };

function gerund(label: string): string {
  return GERUND[label] ?? label;
}

function ml(x: number): string {
  return x >= 100 ? x.toFixed(0) : x.toFixed(1);
}

/** Words for the end of a run: who stayed driest and by how much. */
export function verdict(lanes: readonly LaneOutcome[]): Verdict {
  const byWater = [...lanes].sort((a, b) => a.water - b.water);
  const driest = byWater[0]!;
  const wettest = byWater[byWater.length - 1]!;
  const fastest = [...lanes].sort((a, b) => b.speed - a.speed)[0]!;
  const lessPct = wettest.water > 0 ? (1 - driest.water / wettest.water) * 100 : 0;

  if (lessPct < 0.5) {
    return {
      winner: driest.label,
      headline: 'A dead heat.',
      detail: `Every lane caught about ${ml(driest.water)} mL. Speed makes no difference in this rain.`,
    };
  }

  const headline = `${gerund(driest.label)} kept you driest: ${ml(driest.water)} mL, ${lessPct.toFixed(0)}% less than ${gerund(wettest.label).toLowerCase()}.`;
  let detail: string;
  if (driest !== fastest) {
    const extra = (fastest.water / driest.water - 1) * 100;
    detail = `Faster was not drier. ${gerund(fastest.label)} caught ${extra.toFixed(0)}% more than ${gerund(driest.label).toLowerCase()}: past the wind's own speed you run into the rain it carries.`;
  } else {
    detail = `${gerund(wettest.label)} spent longer under the rain and caught ${ml(wettest.water - driest.water)} mL more.`;
  }
  return { winner: driest.label, headline, detail };
}
