import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const FALLBACK = {
  bloodGroups: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  receivesFrom: {},
  canDonateTo: {},
  cities: [],
  urgencies: ['NORMAL', 'URGENT', 'CRITICAL'],
  disclaimer: 'Blood group compatibility must be confirmed by a licensed blood bank or healthcare professional.',
  eligibility: { minAge: 18, maxAge: 65, minWeightKg: 50, intervalDays: 90 },
};

const MetaContext = createContext({ meta: FALLBACK, ready: false });

/** Loads blood-group rules, cities and eligibility limits from the API once. */
export function MetaProvider({ children }) {
  const [state, setState] = useState({ meta: FALLBACK, ready: false });
  useEffect(() => {
    api
      .get('/meta')
      .then((meta) => setState({ meta: { ...FALLBACK, ...meta }, ready: true }))
      .catch(() => setState({ meta: FALLBACK, ready: true }));
  }, []);
  return <MetaContext.Provider value={state}>{children}</MetaContext.Provider>;
}

export const useMeta = () => useContext(MetaContext).meta;
