const singleGame = 'One game to 11';
const bestOfThree = 'Best of 3 games to 11';

function round(slots, key, results) {
  const matches = [];
  for (let index = 0; index < slots.length; index += 2) {
    const pair = slots.slice(index, index + 2);
    const id = key + '-' + (index / 2 + 1);
    const [left, right] = pair;
    const ready = Boolean(left && right);
    const signature = ready ? pair.map(entry => entry.id).sort().join(':') : '';
    const saved = results[id];
    const winner = ready
      ? pair.find(entry => saved?.signature === signature && saved.winner === entry.id)
      : left === null || right === null ? left ?? right : undefined;
    // Null is a bye. Undefined is an unresolved feeder match.
    const next = left === null && right === null ? null : winner;
    matches.push({ id, pair, ready, signature, winner, next });
  }
  return matches;
}

function seeded(teams, size) {
  let order = [1, 2];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap(seed => [seed, sum - seed]);
  }
  if (teams.length === 11) {
    // Give CSL a full quadrant, with the other play-in in the mixed quadrant.
    order = [8, 9, 10, 11, 1, 16, 6, 15, 2, 14, 5, 13, 3, 12, 4, 7];
  }
  return order.map(seed => teams[seed - 1] ?? null);
}

export function build({ teams, results }) {
  const size = teams.length > 8 ? 16 : teams.length > 4 ? 8 : 4;
  const namedTeams = teams.map(team => ({ ...team, name: team.players.join(' / ') }));
  const first = round(seeded(namedTeams, size), 'd1', results);
  const doubles = [{ name: size === 16 ? 'Round of 16' : size === 8 ? 'Qualifiers' : 'Opening draw', format: singleGame, matches: first }];
  let qualifiers = first.map(match => match.next);
  if (size === 16) {
    const second = round(qualifiers, 'd2', results);
    doubles.push({ name: 'Quarterfinals', format: singleGame, matches: second });
    qualifiers = second.map(match => match.next);
  } else if (size === 4) {
    // Smaller fields send each entered team straight into singles.
    doubles.length = 0;
    qualifiers = Array.from({ length: 4 }, (_, index) => namedTeams[index] ?? null);
  }

  const player = (team, index) => team && ({
    id: team.id + '-' + index, name: team.players[index], building: team.building
  });
  const singleSlots = qualifiers.flatMap(team => [player(team, 0), player(team, 1)]);
  const quarter = round(singleSlots, 's1', results);
  const semi = round(quarter.map(match => match.next), 's2', results);
  const final = round(semi.map(match => match.next), 's3', results);
  const singles = [
    { name: 'Quarterfinals', format: singleGame, matches: quarter },
    { name: 'Semifinals', format: bestOfThree, matches: semi },
    { name: 'Final', format: bestOfThree, matches: final }
  ];
  return { doubles, singles, champion: final[0].winner, matches: [...doubles, ...singles].flatMap(stage => stage.matches) };
}

export function update(state, change) {
  const next = structuredClone(state);
  change(next);
  const valid = build(next).matches.filter(match => match.ready && match.winner);
  next.results = Object.fromEntries(valid.map(match => [match.id, next.results[match.id]]));
  return next;
}
