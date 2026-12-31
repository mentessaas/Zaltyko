import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Words } from '@/components/club/controls';
import { Icon } from '@/components/club/Icon';
import { Leotard } from '@/components/club/Leotard';
import { Loading, Quiet, Screen, Title, Trouble } from '@/components/club/Screen';
import { webUrl } from '@/lib/api/client';
import { useClubHome, usePendingFees } from '@/lib/api/queries';
import { useCurrentClub } from '@/lib/auth/SessionProvider';
import type { Leotard as Look } from '@/lib/club-design';
import type { FamilyPendingFees } from '@/lib/club/contracts';
import { joinNames, longDay, money } from '@/lib/club/facts';
import { capital, monthName } from '@/lib/club/months';
import { useClub } from '@/lib/ui/theme';

/** Cobros: who owes, how much and since when. Writing a payment down is still done on the web. */
export default function FeesScreen() {
  const seat = useCurrentClub();
  const fees = usePendingFees(seat.organizationId);
  const { data } = fees;
  const looks = new Map<string, Look>(
    useClubHome(seat.organizationId).data?.groups.map(({ groupId, look }) => [groupId, look])
  );
  const retry = () => void fees.refetch();
  if (!data) {
    return (
      <Screen onRefresh={retry}>{fees.isError ? <Trouble error={fees.error} onRetry={retry} /> : <Loading />}</Screen>
    );
  }
  const late = data.totals.filter(({ overdueCents }) => Number(overdueCents) > 0);
  const lines = (late.length ? late : data.totals).map((line) =>
    money(Number(late.length ? line.overdueCents : line.outstandingCents), line.currency)
  );
  const families = data.totals.reduce((sum, line) => sum + (late.length ? line.overdueFamilies : line.families), 0);
  const web = webUrl(`/owner/payments?${new URLSearchParams({ organizationId: seat.organizationId }).toString()}`);
  // On the web, straight to that family.
  const writeDown = (familyId?: string) =>
    void WebBrowser.openBrowserAsync(familyId ? `${web}#familia-${familyId}` : web);
  return (
    <Screen onRefresh={retry} refreshing={fees.isRefetching}>
      <Title
        detail={
          data.items.length
            ? `${families} ${families === 1 ? 'familia' : 'familias'}${late.length ? ', con la fecha pasada' : ', todavía a tiempo'}`
            : undefined
        }
      >
        {data.items.length
          ? `${late.length ? 'Te deben' : 'Faltan por llegar'} ${lines.join(' y ')}`
          : 'No te debe nadie'}
      </Title>
      {data.items.length ? (
        <View>
          {data.items.map((item, index) => (
            <Family
              key={`${item.familyId}-${item.currency}`}
              item={item}
              looks={looks}
              first={!index}
              onPaid={() => writeDown(item.familyId)}
            />
          ))}
        </View>
      ) : (
        <Quiet text="Está todo pagado. Cuando prepares las cuotas del mes, aquí verás quién falta." />
      )}
      {data.total > data.items.length ? (
        <Words tone="soft">
          Ves {data.items.length} de {data.total}. El resto, en la web.
        </Words>
      ) : null}
      <Quiet
        text="Los pagos se apuntan en la web, con el resto de las cuotas. La primera vez te pedirá entrar."
        action={<Button tone="ink" title="Apuntar un pago" onPress={() => writeDown()} />}
      />
    </Screen>
  );
}

function Family({
  item,
  looks,
  first,
  onPaid,
}: {
  item: FamilyPendingFees;
  looks: ReadonlyMap<string, Look>;
  first: boolean;
  onPaid: () => void;
}) {
  const club = useClub();
  const timezone = useCurrentClub().sites[0]?.timezone;
  const [open, setOpen] = useState(false);
  const overdue = Number(item.overdueCents) > 0;
  const amount = money(Number(overdue ? item.overdueCents : item.outstandingCents), item.currency);
  const who =
    item.payerName ?? (item.athleteNames.length ? `Familia de ${joinNames(item.athleteNames)}` : 'Sin nombre');
  const kids = [
    ...new Map(
      item.charges.flatMap((charge) => (charge.athleteId ? [[charge.athleteId, charge] as const] : []))
    ).values(),
  ].slice(0, 2);
  const since = `${overdue ? 'Desde el' : 'Hasta el'} ${longDay(item.oldestDueAt, timezone)}`;
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderColor: club.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${who}, ${overdue ? 'debe' : 'tiene pendiente'} ${amount}. ${since}`}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => ({
          minHeight: 78,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ width: kids.length > 1 ? 58 : 42, flexDirection: 'row' }}>
          {kids.map(({ athleteId, athleteName, groupIds }, index) => {
            const look = groupIds.map((id) => looks.get(id)).find(Boolean);
            return (
              <View key={athleteId} style={{ marginLeft: index ? -26 : 0 }}>
                {look ? (
                  <Leotard look={look} name={athleteName ?? ''} width={42} />
                ) : (
                  <Icon name="gimnastas" size={34} color={club.soft} />
                )}
              </View>
            );
          })}
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Words weight="semi" size={18}>
            {who}
          </Words>
          {item.payerName && item.athleteNames.length ? (
            <Words tone="soft">{joinNames(item.athleteNames)}</Words>
          ) : null}
          <Words size={15} tone="soft">
            {since}
          </Words>
        </View>
        <Words weight="display" size={26} tone={overdue ? 'due' : 'ink'} style={{ fontVariant: ['tabular-nums'] }}>
          {amount}
        </Words>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="derecha" size={18} color={club.soft} />
        </View>
      </Pressable>
      {open ? (
        <View
          style={{
            gap: 10,
            borderRadius: 18,
            borderCurve: 'continuous',
            marginBottom: 14,
            padding: 15,
            backgroundColor: club.fill,
          }}
        >
          {item.charges.map((charge) => (
            <View key={charge.chargeId} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
              <Words style={{ flex: 1 }}>
                {charge.name ?? capital(monthName(charge.servicePeriodStart))}
                {charge.athleteName ? `, ${charge.athleteName}` : ''}
                {Number(charge.paidCents) > 0 ? `. Ya hay ${money(Number(charge.paidCents), item.currency)}` : ''}
              </Words>
              <Words weight="semi" tone={charge.overdue ? 'due' : 'ink'}>
                {money(Number(charge.outstandingCents), item.currency)}
              </Words>
            </View>
          ))}
          <Button tone="ink" title="Apuntar su pago en la web" onPress={onPaid} />
        </View>
      ) : null}
    </View>
  );
}
