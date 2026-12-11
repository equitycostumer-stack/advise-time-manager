const EXPRESIONES_ELI = {
  feliz: "✨",
  atenta: "👀",
  aviso: "🔔",
  alerta: "⚠️",
  apoyo: "💙",
  felicitacion: "🌟",
  celebracion: "🎉"
};

export default function EliAvatar({ mood = "feliz", variant = "round", className = "" }) {
  const expresion = EXPRESIONES_ELI[mood] ? mood : "feliz";
  const imagen = variant === "button" ? "/assets/eli-avatar-button.webp" : "/assets/eli-avatar-round.webp";

  return (
    <span className={`eli-avatar eli-avatar--${variant} eli-avatar--${expresion} ${className}`.trim()} aria-hidden="true">
      <img
        className="eli-avatar__portrait"
        src={imagen}
        alt=""
        loading={variant === "button" ? "eager" : "lazy"}
        decoding="async"
      />
      <span className="eli-avatar__expression">{EXPRESIONES_ELI[expresion]}</span>
    </span>
  );
}
