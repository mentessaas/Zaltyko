import { View } from 'react-native';

import { useSession } from '@/lib/auth/SessionProvider';

import { Segmented } from './controls';

/** For who works in several sites and sees one at a time, as on the web. */
export function SitePicker() {
  const { club, siteId, choose } = useSession();
  if (!club || !siteId || club.sites.length < 2) return null;
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <Segmented
        label="Sede"
        options={club.sites.map(({ id, name }) => ({ value: id, label: name }))}
        value={siteId}
        onChange={(id) => choose({ siteId: id })}
      />
    </View>
  );
}
