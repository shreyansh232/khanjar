// What Arman can bring home besides the book (src/game/evidence.ts), tried in the running game: the sacks in the
// magazine at any time, and the clerk's word once his master is dead. Returns what was offered, and whether it counts.

export async function gather({ page, run, waitGame, waitState }) {
  const offered = async () => {
    await waitGame(0.3);
    return run(() => {
      const el = document.querySelector('.kh-action');
      return el && !el.classList.contains('kh-hidden') ? el.textContent : null;
    });
  };
  const take = async (id) => {
    await page.keyboard.press('KeyE');
    await waitGame(0.3);
    return run((id) => window.__khanjar.mission.deeds.has(id), id);
  };
  const byTheClerk = () => run(() => {
    const { player, mission: { clerk } } = window.__khanjar;
    player.teleport(clerk.x, clerk.y, clerk.z - 1.2, 0);
  });

  await run(async () => {
    const { SACKS } = await import('/src/game/places.ts');
    window.__khanjar.player.teleport(SACKS.x, 0, SACKS.z - 1.1, 0);
  });
  const sacks = { prompt: await offered(), done: await take('sacks') };

  await byTheClerk();
  const before = await offered();
  await run(() => {
    const { player, mission: { target } } = window.__khanjar;
    const { x, y, z } = target.position;
    const yaw = target.character.root.rotation.y;
    player.teleport(x - Math.sin(yaw), y, z - Math.cos(yaw), yaw);
  });
  await waitGame(0.2);
  await page.keyboard.press('KeyE');
  await waitState('escape', 4000);
  await byTheClerk();
  return { sacks, clerkWrites: { before, after: await offered(), done: await take('page') } };
}
