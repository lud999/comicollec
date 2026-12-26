// Séries que la BnF décrit souvent sans numéro de tome : l'ordre des albums est donné ici, par titre.
import '../bnf.js'
const { norm } = BNF

const LISTES = [
  { nom: 'Astérix', editeur: /albert rene|hachette|dargaud/, tomes: `Astérix le Gaulois|La serpe d'or|Astérix et les Goths|Astérix gladiateur|Le tour de Gaule d'Astérix|Astérix et Cléopâtre|Le combat des chefs|Astérix chez les Bretons|Astérix et les Normands|Astérix légionnaire|Le bouclier arverne|Astérix aux Jeux olympiques|Astérix et le chaudron|Astérix en Hispanie|La zizanie|Astérix chez les Helvètes|Le domaine des dieux|Les lauriers de César|Le devin|Astérix en Corse|Le cadeau de César|La grande traversée|Obélix et compagnie|Astérix chez les Belges|Le grand fossé|L'odyssée d'Astérix|Le fils d'Astérix|Astérix chez Rahàzade|La rose et le glaive|La galère d'Obélix|Astérix et Latraviata|Astérix et la rentrée gauloise|Le ciel lui tombe sur la tête|L'anniversaire d'Astérix et Obélix|Astérix chez les Pictes|Le papyrus de César|Astérix et la Transitalique|La fille de Vercingétorix|Astérix et le griffon|L'iris blanc|Astérix en Lusitanie` },
  { nom: 'Les aventures de Tintin', editeur: /casterman|moulinsart/, tomes: `Tintin au pays des Soviets|Tintin au Congo|Tintin en Amérique|Les cigares du pharaon|Le lotus bleu|L'oreille cassée|L'île noire|Le sceptre d'Ottokar|Le crabe aux pinces d'or|L'étoile mystérieuse|Le secret de la Licorne|Le trésor de Rackham le Rouge|Les 7 boules de cristal|Le temple du soleil|Tintin au pays de l'or noir|Objectif Lune|On a marché sur la Lune|L'affaire Tournesol|Coke en stock|Tintin au Tibet|Les bijoux de la Castafiore|Vol 714 pour Sydney|Tintin et les Picaros|Tintin et l'alph-art` }
]
const simple = s => norm(s).replace(/ (et|and) /g, ' ').replace(/\bsept\b/g, '7').replace(/^(les|le|la|l|une|un) /, '').replace(/ /g, '')
const INDEX = LISTES.map(l => ({ ...l, titres: new Map(l.tomes.split('|').map((t, i) => [simple(t), [i + 1, t]])) }))
INDEX[1].titres.set(simple("Au pays de l'or noir"), [15, "Tintin au pays de l'or noir"])

/** { name, n, title } si la notice est un album d'une de ces séries, sinon null. */
export function reconnue(r) {
  const pub = norm(r.pub.join(' '))
  for (const l of INDEX) {
    if (!l.editeur.test(pub)) continue
    for (const t of [r.a[0], r.i[0], r.e[0]]) { const hit = t && l.titres.get(simple(t)); if (hit) return { name: l.nom, n: hit[0], title: hit[1] } }
  }
  return null
}
