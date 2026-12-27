/** A heading that never breaks "I-80" across two lines. */
export function KeepI80({ text }: { text: string }) {
  return text.split(/(I-80)/).map((part, index) =>
    part === "I-80" ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
