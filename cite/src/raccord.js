// Où les abysses se trouvent sous la cité : le point (x, y, z) des abysses est le point (x + D.x, y + D.y, z + D.z) de
// la cité. La surface de la mer (y = 36 là-bas) y tombe à 0. Rien d'autre ici : la tour charge ce fichier au démarrage.
export const DECALAGE = { x: -337, y: -36, z: 846 };      // devant la jetée de l'hydrobase, à l'écart de tout quai

// En repère des abysses :
export const ZONE = { x: 0, z: -12, r: 165 };             // le disque où la mer est assez profonde pour plonger
export const PILOTIS = [[-46, -24], [46, -28], [-44, 26], [48, 32], [-22, -76], [26, -80], [0, 66], [-80, -4], [82, 6]];   // leurs têtes affleurent
export const ASCENSEUR = { x: 0, z: 38.1, r: 1.2 };       // la colonne de l'ascenseur, qui monte jusqu'à la surface
