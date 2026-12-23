import type { PersonalGroup, UserProfile } from './types.js';

/** Shown only until the signed-in person has been loaded: no name, no rights. */
export const PENDING_USER: UserProfile = {
  id: '',
  name: '',
  email: null,
  role: 'viewer',
  isSuperAdmin: false,
};

/** Sample person for the sample assets only. Not the signed-in person. */
export const CURRENT_USER: UserProfile = {
  id: 'usr-default-me',
  name: 'Antti Työntekijä',
  email: 'antti.tyontekija@evl.fi',
  role: 'admin',
  isSuperAdmin: true,
  parishSlug: 'riihimaki',
  parishName: 'Riihimäen seurakunta',
};

export const INITIAL_PERSONAL_GROUPS: PersonalGroup[] = [
  {
    id: 'grp-general',
    name: 'Kännykkäkuvat & Tilaisuudet',
    description: 'Puhelimella napatut tuoreet kuvat',
    retentionHours: 72,
    itemCount: 3,
    createdAt: '2026-11-20T10:00:00Z',
  },
  {
    id: 'grp-leirit',
    name: 'Riparileiri 2026',
    description: 'Nuorisotyön ja leirikeskuksen kuvamateriaalit',
    retentionHours: 168,
    itemCount: 2,
    createdAt: '2026-11-22T14:30:00Z',
  },
];
