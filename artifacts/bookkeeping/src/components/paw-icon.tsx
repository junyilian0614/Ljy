export function PawIcon({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Spoiled Paws Manager"
    >
      <rect width="100" height="100" rx="22" fill="#7C5C3E" />
      {/* toe pads */}
      <ellipse cx="24" cy="44" rx="10" ry="13" fill="#FDF8F3" />
      <ellipse cx="39" cy="34" rx="10" ry="13" fill="#FDF8F3" />
      <ellipse cx="61" cy="34" rx="10" ry="13" fill="#FDF8F3" />
      <ellipse cx="76" cy="44" rx="10" ry="13" fill="#FDF8F3" />
      {/* main pad */}
      <ellipse cx="50" cy="66" rx="22" ry="18" fill="#FDF8F3" />
    </svg>
  );
}
