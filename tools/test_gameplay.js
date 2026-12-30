(async () => {
  const G = GAME, p = G.player, s = p.state, results = [];
  const check = (name, ok, detail) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} (${detail})`);
  const run = (keys, sec) => { p.setKeys(keys); G.advance(Math.round(sec * 30)); p.setKeys([]); };
  const at = () => `x=${s.pos.x.toFixed(1)} y=${s.pos.y.toFixed(2)} z=${s.pos.z.toFixed(1)}`;
  const go = (x, z, yaw, y) => { G.view('gameplay'); p.teleport(x, z, yaw, y); G.advance(10); };
  const E = () => { G.advance(1); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); };

  go(-300, 100, 0); let z0 = s.pos.z; run(['KeyW'], 3); const walk = s.pos.z - z0;
  check('walking', walk > 4 && walk < 6, walk.toFixed(1) + ' m in 3 s');
  go(-300, 60, 0); z0 = s.pos.z; run(['KeyW', 'ShiftLeft'], 3); const sprint = s.pos.z - z0;
  check('running', sprint > 13, sprint.toFixed(1) + ' m in 3 s');
  go(-300, 100, 0); run(['Space'], 0.2); G.advance(2); const air = s.pos.y; G.advance(60);
  check('jump and land', air > 2.8 && Math.abs(s.pos.y - 2.54) < 0.1, `apex>${air.toFixed(2)}, landed ${s.pos.y.toFixed(2)}`);
  // control tower wall: walk into it from the west
  go(-250, 26, Math.PI / 2); run(['KeyW'], 8);
  check('building collision', s.pos.x < -243, at());
  go(-164, 87, -Math.PI / 2); run(['KeyW'], 6);
  check('pool hall wall collision', s.pos.x > -169 && s.pos.x < -167, at());
  // sea: walk off the beach and into deeper water, then back
  go(455, 130, Math.PI / 2); run(['KeyW', 'ShiftLeft'], 25);
  check('wade to swim transition', s.swimming && s.pos.y < -0.6, at() + ' swimming=' + s.swimming);
  run(['KeyW'], 1);
  s.yaw = -Math.PI / 2; run(['KeyW', 'ShiftLeft'], 30);
  check('swim back ashore', !s.swimming && s.pos.y > 0, at() + ' swimming=' + s.swimming);
  // harbour: swim against the quay and climb out
  go(55, 250, Math.PI); G.advance(30);
  const inWater = s.swimming; run(['KeyW'], 14); run(['KeyW', 'Space'], 0.3); G.advance(30);
  check('climb quay from water', inWater && !s.swimming && s.pos.y > 2, at());
  // indoor pool
  go(-152, 46, 0); G.advance(10); const deck = s.pos.y; run(['KeyW'], 5); G.advance(30);
  check('walk into pool and swim', s.swimming, `deck ${deck.toFixed(2)}, now ${at()}`);
  run(['KeyW'], 30); run(['KeyW', 'Space'], 0.3); G.advance(30);
  check('climb out of pool', !s.swimming && s.pos.y > 2.6, at());
  // interactions
  go(-373, 52, Math.PI); const before = G.world.interactables.map(i => i.label()).join('|');
  E(); G.advance(200);
  check('hangar door toggles', G.world.interactables.map(i => i.label()).join('|') !== before, 'label changed');
  const gate = G.world.interactables.find(i => /gate/i.test(i.label()));
  go(gate.x, gate.z + 3, Math.PI); E(); G.advance(60); run(['KeyW'], 5);
  check('raised gate lets player through', s.pos.z < gate.z - 2, at());
  const rotor = G.world.interactables.find(i => /rotor/i.test(i.label()));
  go(rotor.x, rotor.z, 0); E(); G.advance(10);
  check('rotors start', /Shut down/.test(rotor.label()), rotor.label());
  // free camera
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
  const c0 = G.camera.position.clone(); run(['KeyW'], 1);
  check('free camera', s.free && G.camera.position.distanceTo(c0) > 8, G.camera.position.distanceTo(c0).toFixed(1) + ' m');
  for (const w of ['clear', 'overcast', 'storm']) { G.setWeather(w); G.advance(5); }
  check('weather switching', G.weather.name === 'storm', G.weather.name);
  return '\n' + results.join('\n');
})()
