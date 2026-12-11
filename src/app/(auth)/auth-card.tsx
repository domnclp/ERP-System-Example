import { BrandMark } from "@/components/brand-mark";

// The centered sign-in card on the blurred backdrop, shared by every
// step of signing in.
export function AuthCard({
  titleId,
  children,
}: {
  titleId: string;
  children: React.ReactNode;
}) {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
      <Backdrop />

      <section
        aria-labelledby={titleId}
        className="grid w-full max-w-[50rem] overflow-hidden rounded-2xl bg-surface shadow-[0_24px_60px_var(--float-shadow-color)] md:min-h-[37.5rem] md:grid-cols-2"
      >
        <div className="flex items-center gap-4 bg-mist px-6 py-5 md:flex-col md:items-start md:justify-between md:px-10 md:py-10">
          <div className="hidden md:block">
            <p className="text-xl font-bold text-ink">Welcome</p>
            <span aria-hidden="true" className="mt-3 block h-[3px] w-10 rounded-full bg-brick" />
          </div>
          <div className="flex items-center gap-4 md:w-full md:flex-col md:gap-5">
            <BrandMark size={44} tone="dark" className="md:hidden" />
            <BrandMark size={128} tone="dark" className="hidden md:flex" />
            <p className="font-display text-xl leading-tight font-semibold text-ink md:text-center md:text-2xl">
              Acme
              <br className="hidden md:block" /> Enterprises
            </p>
          </div>
          <p className="hidden text-sm text-ink md:block">
            Need an account? Ask your system administrator.
          </p>
        </div>

        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 md:py-10">{children}</div>
      </section>
    </main>
  );
}

// Soft motion-blurred streaks after the reference sign-in the user chose:
// navy leads, brick red is the third color (fewer, narrower streaks), on the
// warm ground. In dark mode a wash dims it. Purely decorative.
function Backdrop() {
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[var(--backdrop-ground)]">
      <div className="absolute inset-0 scale-125 -rotate-[8deg] blur-[28px]">
        <span className="absolute top-[2%] -left-[10%] h-[9%] w-[70%] rounded-full bg-mist" />
        <span className="absolute top-[9%] left-[40%] h-[5%] w-[75%] rounded-full bg-[#9aa8c8]" />
        <span className="absolute top-[15%] -left-[5%] h-[5%] w-[45%] rounded-full bg-[#b9878b]" />
        <span className="absolute top-[22%] left-[30%] h-[4%] w-[60%] rounded-full bg-mist" />
        <span className="absolute top-[29%] left-[55%] h-[8%] w-[70%] rounded-full bg-[#7f8fb8]" />
        <span className="absolute top-[34%] -left-[15%] h-[6%] w-[65%] rounded-full bg-[#aeb8d3]" />
        <span className="absolute top-[43%] left-[10%] h-[5%] w-[50%] rounded-full bg-copy-2" />
        <span className="absolute top-[48%] left-[50%] h-[9%] w-[80%] rounded-full bg-[#5f71a0]" />
        <span className="absolute top-[57%] -left-[10%] h-[7%] w-[70%] rounded-full bg-[#c9d3e6]" />
        <span className="absolute top-[62%] left-[60%] h-[4%] w-[42%] rounded-full bg-[#8b2635]" />
        <span className="absolute top-[70%] left-[60%] h-[7%] w-[60%] rounded-full bg-[#9aa8c8]" />
        <span className="absolute top-[76%] -left-[5%] h-[8%] w-[60%] rounded-full bg-[#7f8fb8]" />
        <span className="absolute top-[86%] left-[25%] h-[5%] w-[50%] rounded-full bg-[#a8636a]" />
        <span className="absolute top-[93%] -left-[10%] h-[7%] w-[60%] rounded-full bg-[#aeb8d3]" />
      </div>
      <div className="absolute inset-0 bg-[var(--backdrop-wash)]" />
    </div>
  );
}
