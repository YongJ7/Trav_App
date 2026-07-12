export type ParticipantId = string;

export type ExpenseCategory =
  | "food"
  | "transport"
  | "accommodation"
  | "ticket"
  | "shopping"
  | "other";

export type ChargeType = "common" | "personal";

export interface Participant {
  id: ParticipantId;
  name: string;
}

export interface VisitPlace {
  id: string;
  name: string;
  localName?: string;
  mapUrl?: string;
  visitDate: string;
  note?: string;
}

export interface ExpenseItem {
  id: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  payer: ParticipantId;
  splitCommon: boolean;
  date: string;
  note?: string;
}

export interface Trip {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  participants: Participant[];
  visitPlaces: VisitPlace[];
  expenses: ExpenseItem[];
}

export type ParticipantId = string;

export interface BalanceSummary {
  total: number;
  commonTotal: number;
  personalTotal: Record<ParticipantId, number>;
  settlement: Record<ParticipantId, number>;
}
