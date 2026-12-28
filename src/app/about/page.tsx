import type { Metadata } from 'next';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/shell/ScreenHeader';
import { COPYRIGHT_YEAR, shareMetadata } from '@/data/site';
import { weaponIndex } from '@/data/weapons';
import { day } from '@/format/date';

const title = 'About';
const description =
  'What the verdicts and marks mean, where Forgeline gets its weapon recipes and pictures, and how to report a mistake.';

export const metadata: Metadata = {
  title,
  description,
  ...shareMetadata({ title, description, path: '/about/' }),
};

export default function AboutPage() {
  return (
    <div className="prose">
      <ScreenHeader title="About" context="What the verdicts mean, where the data comes from, and how to report a mistake." />

      <h2>What the verdicts mean</h2>
      <dl className="legend">
        <div>
          <dt data-tone="safe">
            <Icon name="safe" size={20} />
            Safe to sell
          </dt>
          <dd>Nothing you still have to build needs it. A number after it is how many copies are spare.</dd>
        </div>
        <div>
          <dt data-tone="keep">
            <Icon name="keep" size={20} />
            Keep
          </dt>
          <dd>Recipes you haven&apos;t finished need it. The number is how many copies to hold on to.</dd>
        </div>
        <div>
          <dt data-tone="check">
            <Icon name="check" size={20} />
            Check
          </dt>
          <dd>
            It goes into another weapon, and Forgeline doesn&apos;t know yet whether you have built that
            one. Mark what you own and this becomes Keep or Safe.
          </dd>
        </div>
        <div>
          <dt data-tone="check">
            <Icon name="check" size={20} />
            Level it first
          </dt>
          <dd>
            You could sell it, but you haven&apos;t mastered it. Level it fully first: the mastery stays
            when the weapon goes.
          </dd>
        </div>
      </dl>

      <h2>What the marks mean</h2>
      <dl className="legend">
        <div>
          <dt>
            <span className="legend__mark" aria-hidden="true">
              <span className="tile__owned-mark" />
            </span>
            Owned
          </dt>
          <dd>You have it and haven&apos;t mastered it yet.</dd>
        </div>
        <div>
          <dt>
            <span className="legend__mark tile__laurel">
              <Icon name="laurel" size={18} />
            </span>
            Mastered
          </dt>
          <dd>You have it, levelled as far as it goes.</dd>
        </div>
        <div>
          <dt>
            <span className="legend__mark tile__star">
              <Icon name="star" size={16} />
            </span>
            Favourite
          </dt>
          <dd>Slot Sweep never suggests selling it.</dd>
        </div>
        <div>
          <dt>
            <span className="legend__mark tile__count">×2</span>
            Copies
          </dt>
          <dd>How many you hold, when it is more than one.</dd>
        </div>
        <div>
          <dt>
            <span className="legend__mark tile__mr">MR 7</span>
            Mastery rank
          </dt>
          <dd>The rank you need before you can use it.</dd>
        </div>
      </dl>

      <div className="when-keyboard">
        <h2>Keys</h2>
        <p>
          Every screen works from the keyboard too. Press <kbd className="keycap">?</kbd> on any of them to see its keys.
        </p>
      </div>

      <h2>Source</h2>
      <p>
        Recipes, weapon names, mastery ranks and pictures come from{' '}
        <a href="https://github.com/wfcd/warframe-items">
          <code>@wfcd/items</code>
        </a>
        , an open-source package maintained by the Warframe Community Developers and built from
        Digital Extremes&apos; public game data export. This build used version{' '}
        {weaponIndex.sourceVersion}.
      </p>

      <h2>How it is built</h2>
      <p>
        A script reads the weapon files, keeps every recipe component that is itself a weapon, adds
        up the copy counts, and writes one index the site is built from. Pictures are downloaded
        during the same build and converted to WebP in three sizes, then served from Forgeline&apos;s
        own hosting rather than someone else&apos;s server.
      </p>
      <p>
        It runs once a month. This build is from{' '}
        <time dateTime={weaponIndex.generatedAt}>{day(weaponIndex.generatedAt)}</time> and
        covers {weaponIndex.counts.weapons} weapons, of which {weaponIndex.counts.ingredients} are
        ingredients in another recipe. The newest weapon in this data arrived in{' '}
        {weaponIndex.newestWeaponUpdate}.
      </p>

      <h2>What it leaves out</h2>
      <p>
        Only weapons are tracked. Warframes, companions and Archwing parts have recipes of their
        own, but no weapon recipe consumes one, so leaving them out cannot make a sell check wrong.
        Resources such as Orokin Cells are part of a recipe but are not tracked. Modular weapons
        (Zaws, Kitguns) are left out because their parts are not weapons you sell.
      </p>

      <h2>Found a mistake?</h2>
      <p>
        Recipes change with game updates, and a wrong answer here could cost you a farm. Please
        report anything that looks off by opening an issue on{' '}
        <a href="https://github.com/NamanSharma1704/Forgeline/issues">the Forgeline repository</a>,
        naming the weapon and what you expected.
      </p>

      <h2>Legal</h2>
      <p>
        Forgeline is free, has no adverts and is not affiliated with or endorsed by Digital
        Extremes. Warframe is a trademark of Digital Extremes Ltd. Weapon pictures are Digital
        Extremes&apos; game assets, used here under the non-commercial terms of the Warframe
        Content Policy.
      </p>
      <p>
        Forgeline&apos;s own code, design, crest and artwork are &copy; {COPYRIGHT_YEAR} Forgeline.
      </p>
      <p>
        Weapon pages link to the Warframe Wiki and to warframe.market. Both are community sites,
        not part of Forgeline. The links carry no tracking and earn nothing, and each was checked to
        lead to a real page when the data was last refreshed.
      </p>
    </div>
  );
}
