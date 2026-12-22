import { PageTitle } from "../components/UI";
import type { Account } from "../lib/playerFinder";
import ResearchExplorer from "./learn/Research";
export default function Research({ selection }: { selection?: Account }) {
  return (
    <>
      <PageTitle title="Research" />
      <ResearchExplorer selection={selection} />
    </>
  );
}
