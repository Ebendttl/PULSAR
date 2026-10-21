// Creator form state and validation, mirroring the on-chain limits in
// drop.move so creators see problems before signing anything.
import { WALRUS } from "./config.ts";
import { parseSui } from "./format.ts";
import type { CreateDropInput } from "./transactions.ts";

export interface LaunchForm {
  title: string;
  artist: string;
  description: string;
  category: number;
  free: boolean;
  price: string;
  supply: string;
  perWallet: string;
  royalty: string;
  scheduled: boolean;
  startsAt: string;
  hasEnd: boolean;
  endsAt: string;
}

export const EMPTY_FORM: LaunchForm = {
  title: "",
  artist: "",
  description: "",
  category: 0,
  free: false,
  price: "1",
  supply: "100",
  perWallet: "0",
  royalty: "10",
  scheduled: false,
  startsAt: "",
  hasEnd: false,
  endsAt: "",
};

export type FormErrors = Partial<Record<keyof LaunchForm | "cover" | "content", string>>;

const isInt = (value: string) => /^\d+$/.test(value.trim());

export function validateLaunch(
  form: LaunchForm,
  files: { cover?: File | null; content?: File | null },
  now = Date.now(),
): { errors: FormErrors; input?: Omit<CreateDropInput, "coverBlobId"> } {
  const errors: FormErrors = {};
  const title = form.title.trim();
  const artist = form.artist.trim();

  if (!title) errors.title = "Give your drop a title.";
  else if (new TextEncoder().encode(title).length > 80) errors.title = "Keep the title under 80 characters.";
  if (!artist) errors.artist = "Who made this?";
  else if (new TextEncoder().encode(artist).length > 60) errors.artist = "Keep the artist name under 60 characters.";
  if (new TextEncoder().encode(form.description).length > 1000) errors.description = "Keep it under 1,000 characters.";

  if (!files.cover) errors.cover = "Add cover art. It's the public face of the drop.";
  else if (!files.cover.type.startsWith("image/")) errors.cover = "Cover must be an image.";
  else if (files.cover.size > WALRUS.maxBytes) errors.cover = "Cover must be under 10 MB.";
  if (!files.content) errors.content = "Add the work that collectors will unlock.";
  else if (files.content.size > WALRUS.maxBytes - 4096) errors.content = "The work must be under 10 MB on testnet.";

  const price = form.free ? 0n : parseSui(form.price);
  if (price === null) errors.price = "Enter a price like 1 or 0.5.";
  else if (!form.free && price === 0n) errors.price = "Switch on Free instead of pricing at 0.";

  const supply = isInt(form.supply) ? Number(form.supply) : NaN;
  if (!(supply >= 1 && supply <= 100_000)) errors.supply = "Supply must be 1 to 100,000.";

  const perWallet = isInt(form.perWallet) ? Number(form.perWallet) : NaN;
  if (!(perWallet >= 0)) errors.perWallet = "Use 0 for no limit.";
  else if (supply >= 1 && perWallet > supply) errors.perWallet = "Can't exceed supply.";

  const royalty = Number(form.royalty);
  if (!/^\d+(\.\d)?$/.test(form.royalty.trim()) || royalty < 0 || royalty > 20) {
    errors.royalty = "Royalty must be between 0% and 20%.";
  }

  const startsAt = form.scheduled ? Date.parse(form.startsAt) : 0;
  if (form.scheduled && (Number.isNaN(startsAt) || startsAt <= now)) errors.startsAt = "Pick a time in the future.";
  const endsAt = form.hasEnd ? Date.parse(form.endsAt) : 0;
  if (form.hasEnd && (Number.isNaN(endsAt) || endsAt <= Math.max(startsAt, now))) {
    errors.endsAt = "The drop must end after it opens.";
  }

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    input: {
      title,
      artist,
      description: form.description.trim(),
      category: form.category,
      price: price!,
      supply,
      perWalletLimit: perWallet,
      startsAt,
      endsAt,
      royaltyBps: Math.round(royalty * 100),
    },
  };
}

/** Which wizard step owns each field, so errors can send the creator back. */
export const FIELD_STEP: Record<keyof FormErrors, number> = {
  title: 0,
  artist: 0,
  description: 0,
  category: 0,
  cover: 1,
  content: 1,
  free: 2,
  price: 2,
  supply: 2,
  perWallet: 2,
  royalty: 2,
  scheduled: 2,
  startsAt: 2,
  hasEnd: 2,
  endsAt: 2,
};
