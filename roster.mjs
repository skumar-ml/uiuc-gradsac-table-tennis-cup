// The initial draw is grouped by building, with both "Other" pairs together.
const roster = [
  ['ECEB', 'Maanvik Poddar', 'Sathvik Chakravarthy'],
  ['Beckman', 'Meenakshi Chauhan', 'Harbin Li'],
  ['HMNTL', 'Hossein Ataee', 'Yushi Zhou'],
  ['Other', 'Rishabh', 'Eshika Pathak'],
  ['Beckman', 'Haolong', 'Yu-Hsiang Wang'],
  ['ECEB', 'Yunkai Yu', 'Jay Chiang'],
  ['Other', 'Kostas', 'Dimitris'],
  ['CSL', 'Anay Koorapaty', 'Avyay Koorapaty'],
  ['CSL', 'Wooram Lee', 'Farzad Kamalabadi'],
  ['CSL', 'Yijin Wang', 'Junji Yan'],
  ['CSL', 'Vignesh Sundaresha', 'Ameya Anjarlekar']
];

export function initialState() {
  return {
    teams: roster.map(([building, first, second], index) => ({
      id: 'roster-' + (index + 1), building, players: [first, second]
    })),
    results: {}
  };
}
