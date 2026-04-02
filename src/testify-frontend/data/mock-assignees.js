/**
 * Injected into assignable-user lists when VITE_MOCK_ASSIGNEES=true.
 * Display names are persisted as assigned_to on failures (same as real users).
 */
export const MOCK_ASSIGNEES = [
  { id: '__mock__ashish-bhat', name: 'Ashish Bhat' },
  { id: '__mock__nitin-prajapati', name: 'Nitin Prajapati' },
  { id: '__mock__gaurav-algur', name: 'Gaurav Algur' },
  { id: '__mock__vaibhav-jadhav', name: 'Vaibhav Jadhav' },
  { id: '__mock__manisha-more', name: 'Manisha More' },
  { id: '__mock__deepak-sharma', name: 'Deepak Sharma' },
  { id: '__mock__prasad-kenjal', name: 'Prasad Kenjal' },
];

/**
 * @param {Array<{ id: string, name: string }>} apiUsers
 * @returns {Array<{ id: string, name: string }>}
 */
export function mergeMockAssignees(apiUsers) {
  if (import.meta.env.VITE_MOCK_ASSIGNEES !== 'true') {
    return apiUsers;
  }
  const namesSeen = new Set(
    (apiUsers || []).map((u) => String(u.name || '').toLowerCase()),
  );
  const merged = [...(apiUsers || [])];
  for (const m of MOCK_ASSIGNEES) {
    const key = m.name.toLowerCase();
    if (!namesSeen.has(key)) {
      namesSeen.add(key);
      merged.push(m);
    }
  }
  return merged;
}
