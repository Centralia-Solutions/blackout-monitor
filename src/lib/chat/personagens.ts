// Personagens do chat: animal (define o avatar) + adjetivo que não muda com o gênero + número.
export const ANIMAIS = [
  ["coruja", "Coruja"], ["lobo", "Lobo"], ["raposa", "Raposa"], ["tucano", "Tucano"], ["capivara", "Capivara"],
  ["onca", "Onça"], ["polvo", "Polvo"], ["tartaruga", "Tartaruga"], ["gato", "Gato"], ["panda", "Panda"],
  ["pinguim", "Pinguim"], ["coala", "Coala"], ["arara", "Arara"], ["tamandua", "Tamanduá"], ["baleia", "Baleia"],
  ["golfinho", "Golfinho"], ["camaleao", "Camaleão"], ["lontra", "Lontra"], ["urso", "Urso"], ["ourico", "Ouriço"],
  ["esquilo", "Esquilo"], ["flamingo", "Flamingo"], ["preguica", "Preguiça"], ["mico-leao", "Mico-leão"],
] as const;

export const ADJETIVOS = [
  "Veloz", "Gentil", "Feliz", "Valente", "Elegante", "Brilhante", "Paciente", "Leal", "Sagaz", "Audaz", "Tenaz", "Amável",
  "Ágil", "Hábil", "Notável", "Vibrante", "Constante", "Inteligente", "Prudente", "Alegre", "Livre", "Nobre", "Firme", "Cortês",
];

// Quando os avatares do Flow chegarem em public/avatares/avatar-<id>.png, mude para true.
export const AVATARES_PRONTOS = false;

export type Personagem = { nome: string; avatar: string };

const CORES = ["#1F50C2", "#2F5CC4", "#24479A", "#3D73DB", "#4A7FE6", "#0E2240"];
export const corDoAvatar = (id: string) => CORES[Math.max(0, ANIMAIS.findIndex(([a]) => a === id)) % CORES.length];
export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

export function sortearPersonagem(aleatorio: (n: number) => number): Personagem {
  const [id, animal] = ANIMAIS[aleatorio(ANIMAIS.length)];
  const adj = ADJETIVOS[aleatorio(ADJETIVOS.length)];
  return { nome: `${animal} ${adj} ${10 + aleatorio(90)}`, avatar: id };
}
