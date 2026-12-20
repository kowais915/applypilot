import { openAccount, startConnect, upgrade, useCloudMe } from "@/lib/cloudui";
import { useData } from "@/lib/store";
import { cx } from "./ui";

/** Top-right of the panel: Sign in + Upgrade when signed out, the account when signed in. */
export function AccountChip() {
  const [data] = useData();
  const { me } = useCloudMe();
  const link = data.cloud;
  const plan = me?.plan ?? link?.plan;
  const email = me?.email ?? link?.email ?? "";

  if (!link)
    return (
      <div className="flex items-center gap-2">
        <button className="text-[12px] font-medium text-muted hover:text-ink hover:underline" onClick={() => void startConnect(false)}>
          Sign in
        </button>
        <UpgradePill onClick={() => upgrade(false)} />
      </div>
    );

  return (
    <div className="flex items-center gap-2">
      {plan !== "cloud" && <UpgradePill onClick={() => upgrade(true)} />}
      <button
        title={`${email || "Your account"}${plan === "cloud" ? " · Cloud" : ""}\nOpen your account`}
        onClick={openAccount}
        className="flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 ring-1 ring-ink/15 hover:bg-ink/5"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] font-bold uppercase text-mark">{(email || "?").slice(0, 1)}</span>
        <span className="text-[11px] font-semibold">{plan === "cloud" ? "Cloud" : "Free"}</span>
      </button>
    </div>
  );
}

export function UpgradePill({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={cx("rounded-full bg-mark px-2.5 py-1 text-[11.5px] font-bold text-ink hover:bg-[#f0c800]", className)}>
      Upgrade
    </button>
  );
}
