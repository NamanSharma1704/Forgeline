import type { Metadata } from 'next';
import { BuildPlanner } from '@/components/BuildPlanner';
import { shareMetadata } from '@/data/site';

const title = 'Build planner';
const description =
  'Pick the Warframe weapon you want and Forgeline lists every weapon needed down the whole chain, what you already have, and what is left to build or get.';

export const metadata: Metadata = {
  title,
  description,
  ...shareMetadata({ title, description, path: '/plan/' }),
};

export default function PlanPage() {
  return <BuildPlanner />;
}
