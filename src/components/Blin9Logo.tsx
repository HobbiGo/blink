type Blin9LogoProps = {
  className?: string;
};

export default function Blin9Logo({ className = "" }: Blin9LogoProps) {
  return (
    <span className={`blin9-wordmark ${className}`} aria-label="BLIN9">
      <span>BLIN</span>
      <span className="blin9-wordmark-nine">9</span>
    </span>
  );
}
