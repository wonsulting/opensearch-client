import { initials } from "@/lib/format";

type AvatarUser = {
  firstName: string;
  lastName: string;
  photoUrl?: string | null;
};

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-lg",
};

export default function Avatar({
  user,
  size = "md",
  className = "",
}: {
  user: AvatarUser;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const base = `inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden font-semibold ${sizes[size]} ${className}`;

  if (user.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={user.photoUrl}
        alt={`${user.firstName} ${user.lastName}`}
        className={`${base} object-cover bg-navy-100`}
      />
    );
  }

  return (
    <span className={`${base} bg-navy-600 text-white`} aria-hidden="true">
      {initials(user)}
    </span>
  );
}
