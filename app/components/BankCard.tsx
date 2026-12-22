import { issuerName, networkName, type NewCard } from "@/lib/cards";

const STYLES = 4;

/** A card drawn as a card: bank, card type and last 4 digits, which is all we know about it. */
export default function BankCard({
  card,
  holder,
  figure,
}: {
  card: NewCard;
  holder?: string | null;
  /** A number in the corner, e.g. what was spent on this card. */
  figure?: { label: string; value: string };
}) {
  // From the card's own digits, so a card keeps its colour wherever it appears.
  const style = [...card.last4].reduce((s, d) => s + Number(d), 0) % STYLES;
  const issuer = issuerName(card.issuer);
  const network = networkName(card.network);
  return (
    <div className={`bank-card bank-card-${style}`}>
      <div className="bank-card-top">
        <span className="bank-card-issuer">{card.issuer === "other" ? "Credit card" : issuer}</span>
        {network !== issuer && <span className="bank-card-network">{network}</span>}
      </div>
      <span className="bank-card-chip" aria-hidden="true" />
      <p className="bank-card-number">
        <span aria-hidden="true">•••• •••• •••• </span>
        <span className="visually-hidden">Ending in </span>
        {card.last4}
      </p>
      <div className="bank-card-foot">
        {holder && (
          <span>
            <small>Card holder</small>
            {holder}
          </span>
        )}
        {figure && (
          <span className="bank-card-figure">
            <small>{figure.label}</small>
            {figure.value}
          </span>
        )}
      </div>
    </div>
  );
}
