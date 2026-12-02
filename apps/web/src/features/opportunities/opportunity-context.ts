import { type Project } from '@wh/contracts';
import { useOutletContext } from 'react-router';

/** What the opportunity workspace passes to its stage screens. */
export interface OpportunityContext {
  project: Project;
}

export const useOpportunity = () => useOutletContext<OpportunityContext>();
