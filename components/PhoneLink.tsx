/** A number to tap: "308-284-7011". */
export function PhoneLink({ phone, name }: { phone: string; name: string }) {
  return (
    <a
      href={`tel:+1${phone.replaceAll("-", "")}`}
      aria-label={`Call ${name}, ${phone}`}
      className="ml-2 inline-block py-1 text-[13px] whitespace-nowrap text-highway tabular-nums underline underline-offset-2 hover:text-amber-dark"
    >
      {phone}
    </a>
  );
}
