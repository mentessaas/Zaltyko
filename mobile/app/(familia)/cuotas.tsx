import { View } from 'react-native';

import { Line, Part, Words } from '@/components/club/controls';
import { KeptNotice, Loading, Screen, Trouble } from '@/components/club/Screen';
import { Stage } from '@/components/club/Stage';
import { useFamilyFees } from '@/lib/api/queries';
import { useWho } from '@/lib/auth/SessionProvider';
import { appNow } from '@/lib/demo';
import type { FamilyAcademyFees, FamilyDiscount, FamilyFee, FamilyFees, FamilyInstalments } from '@/lib/club/contracts';
import { joinNames, money } from '@/lib/club/facts';
import { dayOf, discountSaid, feeName, firstName, isLate, shortDay, totals } from '@/lib/club/family-words';
import { useClub } from '@/lib/ui/theme';

/** What is left to pay, first. Nothing is paid from here. */
export default function FamilyFeesScreen() {
  const { userId } = useWho();
  const read = useFamilyFees(userId);
  const { data } = read;
  const retry = () => void read.refetch();
  if (!data) {
    return (
      <Screen onRefresh={retry}>{read.isError ? <Trouble error={read.error} onRetry={retry} /> : <Loading />}</Screen>
    );
  }
  const { academies, owners } = data;
  const owed = totals(academies.flatMap(({ fees }) => fees));
  const any = academies.some(({ fees }) => fees.length);
  return (
    <Screen onRefresh={retry} refreshing={read.isRefetching}>
      <Stage
        of="cuotas"
        detail={
          academies.length
            ? 'Se pagan en el club, no desde aquí.'
            : 'Solo las ve quien las paga. Si eres tú, dilo en el club para que te las enseñen.'
        }
        title={
          owed.length
            ? `Quedan ${owed.map(({ currency, cents }) => money(cents, currency)).join(' y ')} por pagar`
            : any
              ? 'Está todo pagado'
              : academies.length
                ? 'Todavía no hay cuotas'
                : 'Las cuotas'
        }
      />
      <KeptNotice at={data.keptAt} />
      {academies.map((academy) => (
        <Academy
          key={academy.organizationId}
          academy={academy}
          owners={owners}
          named={academies.length > 1}
          discounts={data.discounts?.[academy.organizationId] ?? []}
          coming={data.coming?.[academy.organizationId] ?? []}
        />
      ))}
    </Screen>
  );
}

function Academy({
  academy,
  owners,
  named,
  discounts,
  coming,
}: {
  academy: FamilyAcademyFees;
  owners: FamilyFees['owners'];
  named: boolean;
  discounts: FamilyDiscount[];
  coming: FamilyInstalments[];
}) {
  const club = useClub();
  // The oldest one first: it is the one to pay before the others.
  const open = academy.fees.filter(({ pendingCents }) => pendingCents > 0).reverse();
  const paid = academy.fees.filter(({ pendingCents }) => pendingCents <= 0);
  const list = (fees: FamilyFee[]) => (
    <View>
      {fees.map((fee, index) => (
        <Fee
          key={fee.invoiceId}
          fee={fee}
          first={!index}
          timezone={academy.timezone}
          owners={owners[fee.invoiceId] ?? []}
        />
      ))}
    </View>
  );
  return (
    <>
      {discounts.length ? (
        <View
          style={{
            borderRadius: 20,
            backgroundColor: club.fill,
            paddingHorizontal: 18,
            paddingVertical: 14,
          }}
        >
          <Words>
            <Words weight="semi">Descuento por hermanas: </Words>
            {discountSaid(discounts)}
          </Words>
        </View>
      ) : null}
      {open.length ? <Part title={named ? academy.organizationName : 'Por pagar'}>{list(open)}</Part> : null}
      {/* Before the paid ones, which are many: nobody would scroll past them. */}
      {coming.map((girl) => (
        <Coming key={`${girl.athleteId}:${girl.season}`} girl={girl} />
      ))}
      {paid.length ? (
        <Part title={named && !open.length ? academy.organizationName : 'Pagadas'}>{list(paid)}</Part>
      ) : null}
    </>
  );
}

/** Said beforehand, so that nobody is surprised in March. It is not owed yet and it is in no total. */
function Coming({ girl: { name, season, currency, coming } }: { girl: FamilyInstalments }) {
  const now = appNow();
  const one = coming.length === 1;
  return (
    <Part title={`${one ? 'El próximo plazo' : 'Los próximos plazos'} de ${firstName(name)}`}>
      <Words tone="soft">{`Del curso ${season}. Todavía no hay que ${one ? 'pagarlo' : 'pagarlos'}.`}</Words>
      <View>
        {coming.map(({ at, of, dueOn, cents }, index) => (
          <Line key={at} first={!index}>
            <View style={{ flex: 1 }}>
              <Words weight="semi" size={18}>{`El ${shortDay(dueOn, now)}`}</Words>
              <Words tone="soft">{`Plazo ${at + 1} de ${of}`}</Words>
            </View>
            <Words weight="display" tone="soft" size={25} style={{ fontVariant: ['tabular-nums'] }}>
              {money(cents, currency)}
            </Words>
          </Line>
        ))}
      </View>
    </Part>
  );
}

function Fee({ fee, first, timezone, owners }: { fee: FamilyFee; first: boolean; timezone: string; owners: string[] }) {
  const now = appNow();
  const open = fee.pendingCents > 0;
  const late = isLate(fee, timezone, now);
  const due = shortDay(dayOf(fee.dueAt, timezone), now);
  return (
    <Line first={first}>
      <View style={{ flex: 1 }}>
        <Words weight="semi" size={18}>
          {feeName(fee, now)}
          {owners.length ? ` de ${joinNames(owners.map(firstName))}` : ''}
        </Words>
        <Words weight={late ? 'semi' : 'text'} tone={late ? 'due' : 'soft'}>
          {!open ? 'Pagada' : late ? `Venció el ${due}` : `Hasta el ${due}`}
          {open && fee.paidCents > 0
            ? `. Ya hay pagados ${money(fee.paidCents, fee.currency)} de ${money(fee.totalCents, fee.currency)}`
            : ''}
          {fee.refundedCents > 0 ? `. Te han devuelto ${money(fee.refundedCents, fee.currency)}` : ''}
        </Words>
      </View>
      <Words weight="display" size={25} style={{ fontVariant: ['tabular-nums'] }}>
        {money(open ? fee.pendingCents : fee.totalCents, fee.currency)}
      </Words>
    </Line>
  );
}
