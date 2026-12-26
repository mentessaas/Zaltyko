import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { ClubFrame } from "@/components/club/ClubFrame";

/** What is there between two screens of the club: the same frame, so that nothing jumps when the page arrives. */
export default function OwnerLoading() {
  const piece = "animate-pulse bg-club-fill motion-reduce:animate-none";
  return (
    <ClubFrame
      nav={
        <div aria-hidden="true" className="flex items-center gap-3 px-4 py-2.5 lg:px-7 lg:py-3">
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0 text-club-go" />
          <span className={`${piece} h-5 w-28 rounded-full`} />
          <span className={`${piece} ml-auto h-12 w-12 rounded-full`} />
          <span className={`${piece} h-12 w-12 rounded-full`} />
        </div>
      }
    >
      <p role="status" className="sr-only">
        Cargando…
      </p>
      <div aria-hidden="true" className="grid gap-4 pt-3">
        <span className={`${piece} h-9 w-56 rounded-xl lg:h-11`} />
        <span className={`${piece} h-52 rounded-[26px] lg:h-72`} />
        <span className={`${piece} h-16 rounded-[18px]`} />
        <span className={`${piece} h-16 rounded-[18px]`} />
      </div>
    </ClubFrame>
  );
}
