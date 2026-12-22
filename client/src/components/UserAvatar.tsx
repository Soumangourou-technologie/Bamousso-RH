import { useState } from 'react';

type Props = { firstName?: string; lastName?: string; avatarUrl?: string | null; size?: number; className?: string };

/** Photo de profil, ou initiales si aucune photo (ou si l'image ne se charge pas). */
const UserAvatar = ({ firstName = '', lastName = '', avatarUrl, size = 40, className = '' }: Props) => {
  const [broken, setBroken] = useState(false);
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (avatarUrl && !broken) {
    return <img src={avatarUrl} alt={`Photo de ${firstName} ${lastName}`.trim()} style={style} onError={() => setBroken(true)}
      className={`rounded-full object-cover shrink-0 shadow-lg ${className}`} />;
  }
  return (
    <div aria-hidden="true" style={style}
      className={`rounded-full bg-linear-to-br from-brand-primary to-brand-accent flex items-center justify-center text-white shrink-0 shadow-lg font-black ${className}`}>
      {initials}
    </div>
  );
};

export default UserAvatar;
