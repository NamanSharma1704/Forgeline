import Link from 'next/link';
import { MasteredFigure, SweepFigure } from '@/components/HomeArsenalStats';
import { HomeSearch } from '@/components/HomeSearch';
import { Icon, type IconName } from '@/components/Icon';
import type { TileWeapon } from '@/components/parts/ArsenalTile';
import { CheckShelf } from '@/components/parts/CheckShelf';
import { RecentChecks } from '@/components/parts/RecentChecks';
import { ScreenHeader } from '@/components/shell/ScreenHeader';
import { WeaponArt } from '@/components/WeaponArt';
import { recipeGraph } from '@/data/engine';
import type { Weapon } from '@/data/types';
import { allWeapons, getWeapon, ingredientWeapons, newWeapons, weaponsInSlot } from '@/data/weapons';
import { createEvaluator, explain } from '@/engine';

/** Weapons players meet early: three that recipes need, and one that none does, so both answers show. */
const FIRST_CHECKS = ['bolto', 'lato', 'braton', 'broken-war'];

const toTile = (weapon: Weapon): TileWeapon => ({
  slug: weapon.slug,
  name: weapon.name,
  slot: weapon.slot,
  image: weapon.image,
  thumb: weapon.thumb,
  mr: weapon.masteryReq,
});

/** One of the four screens (immersion plan 5.6): its name and live figure beside a weapon's picture. */
function Launcher({
  href,
  icon,
  title,
  figure,
  art,
  large = false,
}: {
  href: string;
  icon: IconName;
  title: string;
  figure: React.ReactNode;
  /** The weapon pictured, by slug. */
  art: string;
  /** The mosaic's big tile, whose picture needs the sharper file. */
  large?: boolean;
}) {
  const pictured = getWeapon(art);
  return (
    <Link href={href} className="launcher shape shape--frame">
      <Icon name={icon} size={24} className="launcher__icon" />
      <span className="launcher__title">{title}</span>
      {figure}
      {pictured && <WeaponArt weapon={toTile(pictured)} size={large ? 'full' : 'large'} decorative />}
    </Link>
  );
}

// The answers a new visitor sees; CheckShelf swaps in the player's own.
const evaluator = createEvaluator(recipeGraph, {});
const answersFor = (weapons: readonly TileWeapon[]) =>
  Object.fromEntries(
    weapons.map(({ slug }) => {
      const { headline, tone } = explain(evaluator.verdict(slug), recipeGraph);
      return [slug, { headline, tone }];
    })
  );

/**
 * Home, as the game's Codex menu (immersion plan 5.6). The question as the screen's title and the
 * search under it, first: checking a weapon in five seconds is still the job. Then the four screens as
 * a mosaic of pictures with their live figures, and the shelves of weapons to check, each with its
 * verdict: first checks, weapons new this month, and those recently checked in this browser. On phones
 * the shelves come before the mosaic, since the tabs above already have the four screens.
 */
export default function HomePage() {
  const total = allWeapons().length;
  const ingredientCount = ingredientWeapons().length;
  const recipeCount = allWeapons().filter((weapon) => (weapon.materials?.length ?? 0) > 0 || weapon.madeFrom.length > 0).length;
  const counts = {
    all: total,
    ingredients: ingredientCount,
    primary: weaponsInSlot('primary').length,
    secondary: weaponsInSlot('secondary').length,
    melee: weaponsInSlot('melee').length,
  };
  const first = FIRST_CHECKS.flatMap((slug) => {
    const weapon = getWeapon(slug);
    return weapon ? [toTile(weapon)] : [];
  });
  const fresh = newWeapons().map(toTile);

  return (
    <div className="home">
      <ScreenHeader
        title="Can I sell this?"
        context={`Check any of ${total} Warframe weapons before you sell it.`}
      />
      <HomeSearch counts={counts} />

      <section className="mosaic" aria-label="Screens and your figures">
        <Launcher
          href="/arsenal/"
          icon="slots"
          title="My Arsenal"
          figure={<MasteredFigure total={total} />}
          art="boltor-prime"
          large
        />
        <Launcher href="/sweep/" icon="sell" title="Slot Sweep" figure={<SweepFigure />} art="hek" />
        <Launcher
          href="/plan/"
          icon="queue"
          title="Foundry"
          figure={
            <span className="launcher__figure">
              <strong>{recipeCount}</strong> recipes to plan
            </span>
          }
          art="akjagara"
        />
        <Launcher
          href="/ingredients/"
          icon="blueprint"
          title="Ingredients"
          figure={
            <span className="launcher__figure">
              <strong>{ingredientCount}</strong> weapons other recipes need
            </span>
          }
          art="lex-prime"
        />
      </section>

      <div className="shelves">
        <CheckShelf id="first-checks" title="First checks" weapons={first} answers={answersFor(first)} />
        {fresh.length > 0 && (
          <CheckShelf id="new-weapons" title="New this month" weapons={fresh} answers={answersFor(fresh)} isNew />
        )}
        <RecentChecks />
      </div>
    </div>
  );
}
