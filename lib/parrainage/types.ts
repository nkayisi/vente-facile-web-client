/**
 * Les formes que renvoie `/api/v1/partners/…`.
 *
 * ⚠ MONTANTS ET TAUX EN CHAÎNES (`DecimalField` de DRF) : jamais en `number`,
 * un montant en CDF à sept chiffres perdrait ses unités. Et un montant ne va
 * jamais sans sa devise.
 */

export interface CodeDeParrainage {
  code: string;
  is_custom?: boolean;
  used: boolean;
}

export interface Personne {
  id: string;
  name: string;
}

export interface Creancier extends Personne {
  type: "partner" | "agent";
}

export interface SoldeParDevise {
  currency: string;
  earned: string;
  paid: string;
  due: string;
}

export interface Conditions {
  valid_from: string;
  /** Le taux sur les abonnements ; `null` : rien sur cette source. */
  rate: string | null;
  /** Le taux sur le matériel vendu ; `null` : rien sur cette source. */
  equipment_rate: string | null;
  contract_start: string | null;
  contract_end: string | null;
  reason: string;
}

export interface CoordonneesVersement {
  payout_method: "" | "mobile_money" | "bank";
  mm_number: string;
  mm_operator: string;
  bank_name: string;
  bank_account: string;
  account_holder: string;
}

export interface Partenaire {
  id: string;
  name: string;
  email: string;
  phone: string;
  zone: string;
  code: CodeDeParrainage | null;
  rate: string | null;
  equipment_rate: string | null;
  contract_start: string | null;
  contract_end: string | null;
  contract_ended: boolean;
  is_open: boolean;
  closed_at: string | null;
  agents_count: number;
  /** Établissements rattachés en ce moment. */
  shops_count: number;
  created_at: string;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  phone: string;
  zone: string;
  code: CodeDeParrainage | null;
  rate: string | null;
  equipment_rate: string | null;
  is_active: boolean;
  is_direct: boolean;
  partner_id: string | null;
  partner_name: string | null;
  deactivated_at: string | null;
  suspended_with_partner: boolean;
  shops_count: number;
  created_at: string;
}

export interface AgentDetail extends Agent {
  payout: CoordonneesVersement;
  terms: Conditions[];
  deactivation_reason: string;
  deactivated_by_role: string;
}

export interface PartenaireDetail extends Partenaire {
  first_name: string;
  last_name: string;
  id_number: string;
  has_document: boolean;
  payout: CoordonneesVersement;
  terms: Conditions[];
  closures: Array<{ closed_at: string; close_reason: string; reopened_at: string | null; reopen_reason: string }>;
  agents: Agent[];
}

export interface Usage {
  active_days_30: number | null;
  last_sale: string | null;
}

export interface Rattachement {
  id: string;
  organization: { id: string; name: string; city: string; phone: string; created_at: string };
  partner: Personne | null;
  agent: Personne | null;
  code: string | null;
  source: string;
  valid_from: string;
  valid_to: string | null;
  is_open: boolean;
  reason: string;
  created_at: string;
  usage: Usage;
  subscription: { status: string; plan: string | null } | null;
}

export interface ApercuPaiement {
  payment_id: string;
  reference: string;
  paid_at: string;
  amount: string;
  currency: string;
  outcome: string;
  lines: Array<{ creditor: string; creditor_id: string; amount: string }>;
}

export interface Commission {
  id: string;
  created_at: string;
  month: string;
  kind: "normal" | "catch_up" | "reversal";
  /** Un abonnement payé, ou un appareil vendu. */
  origin: "subscription" | "equipment";
  creditor: Creancier;
  debtor?: Personne | null;
  /** `null` pour l'acheteur libre d'une vente de matériel. */
  organization: Personne | null;
  /** La boutique, ou l'acheteur d'un appareil. */
  buyer: string;
  sale: { id: string; number: string } | null;
  payment_reference?: string;
  paid_at: string | null;
  /** Absent pour un agent : c'est l'assiette de sa commission. */
  payment_amount?: string;
  basis?: string;
  rate?: string;
  amount: string;
  currency: string;
}

export interface Versement {
  id: string;
  created_at: string;
  creditor: Creancier;
  debtor: Personne | null;
  amount: string;
  currency: string;
  paid_on: string;
  method: string;
  reference: string;
  note: string;
  month?: string;
  on_behalf: boolean;
  recorded_by?: string | null;
  is_cancelled: boolean;
  cancelled_at: string | null;
  cancel_reason: string;
}

/* ── Les demandes de versement (`…/demandes-versement/`) ───────────────────── */

export type StatutDemande = "pending" | "settled" | "refused" | "cancelled";

/**
 * Une demande de versement. ⚠ ELLE NE CHANGE AUCUN SOLDE : seul le versement qui
 * la règle en change un. `due_now` est le reste dû AUJOURD'HUI derrière elle :
 * il peut être tombé sous le montant demandé (une contrepassation).
 */
export interface DemandeDeVersement {
  id: string;
  creditor: Creancier;
  /** `null` : Vente Facile doit. */
  debtor: (Personne & { is_open: boolean }) | null;
  amount: string;
  currency: string;
  note: string;
  status: StatutDemande;
  created_at: string;
  decided_at: string | null;
  decision_reason: string;
  payout: string | null;
  due_now: string | null;
}

export interface Releve {
  id: string;
  month: string;
  creditor: Creancier;
  currency: string;
  opening: string;
  commissions: string;
  catch_up: string;
  reversals: string;
  payouts: string;
  closing: string;
  closed_at: string;
}

export interface SoldeAdmin {
  creditor: Creancier;
  debtor: (Personne & { is_open: boolean }) | null;
  balances: SoldeParDevise[];
}

export interface Anomalie {
  id: string;
  kind: string;
  payload: Record<string, string>;
  created_at: string;
  resolved_at: string | null;
  note: string;
}

export interface EntreeJournal {
  id: string;
  created_at: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  target_repr: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  ip_address: string | null;
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** L'espace du réseau. */
export interface Moi {
  role: "partenaire" | "agent";
  name: string;
  email: string;
  phone: string;
  zone: string;
  code: CodeDeParrainage | null;
  referrals_open: boolean;
  read_only: boolean;
  unread_events: number;
  contract?: { rate: string | null; equipment_rate: string | null; start: string | null; end: string | null } | null;
  partner?: { name: string } | null;
}

export interface EtablissementAmene {
  id: string;
  organization: { id: string; name: string; city: string; phone: string; created_at: string };
  since: string;
  is_open: boolean;
  subscription: { status: string; plan: string | null } | null;
  usage: Usage;
  earned: Array<{ currency: string; amount: string }>;
  agent?: Personne | null;
}

export interface SoldesEspace {
  mine: SoldeParDevise[];
  owed_to_agents?: Array<{ agent: Personne; balances: SoldeParDevise[] }>;
}

export interface AgentDuPartenaire extends CoordonneesVersement {
  id: string;
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  zone: string;
  code: CodeDeParrainage | null;
  share: string | null;
  equipment_share: string | null;
  is_active: boolean;
  shops_count: number;
  created_at: string;
  deactivated_at: string | null;
}

export interface Evenement {
  id: string;
  kind:
    | "shop_registered"
    | "first_payment"
    | "trial_expiring"
    | "payout_received"
    | "payout_requested"
    | "payout_refused"
    | "stock_received"
    | "equipment_sale_settled"
    | "equipment_payment_failed";
  payload: Record<string, string | null>;
  created_at: string;
  read_at: string | null;
}

/* ── Les tableaux de bord (`…/tableau-de-bord/`) ───────────────────────────── */

export interface PeriodeServeur {
  key: "30j" | "3m" | "12m";
  start: string;
  end: string;
  previous_start: string;
  previous_end: string;
  grain: "jour" | "semaine" | "mois";
  days: number;
}

export interface CompteCompare {
  value: number;
  previous: number;
  variation: number | null;
}

export interface MontantCompare {
  currency: string;
  value: string;
  previous: string;
  variation: number | null;
}

export interface MontantDevise {
  currency: string;
  amount: string;
}

export interface KpisPilotage {
  shops_registered: CompteCompare;
  shops_paying: CompteCompare;
  first_payments: CompteCompare;
  conversion: { value: number | null; previous: number | null; points: number | null; registered: number; converted: number };
  active_shops: { value: number; open: number };
}

export interface EntonnoirPilotage {
  open: number;
  ever_paid: number;
  trial: number;
  active: number;
  past_due: number;
  lapsed: number;
  none: number;
}

export interface SeriesPilotage {
  buckets: string[];
  shops_registered: number[];
  shops_paying: number[];
  [cle: string]: string[] | number[] | Record<string, string[]>;
}

export interface MembreDuClassement {
  id: string;
  name: string;
  partner_name?: string | null;
  shops_paying: number;
  shops_registered: number;
  earned: MontantDevise[];
}

export interface ContratQuiFinit {
  type: "partner" | "agent";
  id: string;
  name: string;
  end: string;
  days_left: number;
}

export interface CiblesObjectif {
  shops_registered: number;
  shops_paying: number;
}

/** L'objectif d'un mois et ce qui en est fait ; ``null`` quand il n'y en a pas. */
export interface ProgressionObjectif {
  month: string;
  target: CiblesObjectif;
  done: CiblesObjectif;
  set_by_role: "admin" | "partenaire";
}

/** Une ligne de la liste des objectifs. */
export interface LigneObjectif extends ProgressionObjectif {
  id: string;
  subject: { type: "partner" | "agent"; id: string; name: string };
  updated_at: string;
}

export interface MembreDeLEquipe {
  id: string;
  name: string;
  code: string | null;
  is_active: boolean;
  shops_open: number;
  shops_registered: number;
  shops_paying: number;
  due: MontantDevise[];
  objective?: ProgressionObjectif | null;
}

export interface ContratDuPartenaire {
  end: string | null;
  days_left: number | null;
  ended: boolean;
}

/** Une boutique à relancer (`…/a-relancer/`). ⚠ Jamais un montant ni un nombre de ventes. */
export interface Relance {
  id: string;
  organization: { id: string; name: string; city: string; phone: string };
  since: string;
  reasons: Array<"trial_ending" | "past_due" | "inactive">;
  trial_end: string | null;
  days_without_sale: number | null;
  subscription: { status: string; plan: string | null } | null;
  usage: Usage;
  /** Pour le partenaire et l'administration : l'agent qui l'a amenée. */
  agent?: Personne | null;
  /** Pour l'administration seulement. */
  partner?: Personne | null;
}

export interface ResumeRelances {
  count: number;
  top: Relance[];
}

/** Les gains À VENIR si les boutiques renouvellent : une estimation, jamais un dû. */
export interface Estimation {
  is_estimate: true;
  horizon_days: number;
  renewals: number;
  /** Administration : ce que Vente Facile encaisserait, et les commissions que cela ouvrirait. */
  collected?: MontantDevise[];
  commissions?: MontantDevise[];
  /** Réseau : ce que je gagnerais ; pour le partenaire, ce qu'il devrait à ses agents. */
  earned?: MontantDevise[];
  owed_to_agents?: MontantDevise[];
}

export interface TableauAdmin {
  period: PeriodeServeur;
  scope: { type: "global" | "partner" | "agent"; id?: string; name?: string };
  referrals_open?: boolean;
  kpis: KpisPilotage;
  money: {
    commissions: MontantCompare[];
    commissions_by_origin: Record<"subscription" | "equipment", MontantCompare[]>;
    payouts: MontantCompare[];
    collected: MontantCompare[];
    due_now?: { platform?: MontantDevise[]; partners?: MontantDevise[]; to_me?: MontantDevise[] };
    owed_to_agents?: MontantCompare[];
    paid_to_agents?: MontantCompare[];
    due_to_me?: MontantDevise[];
    due_to_agents?: MontantDevise[];
  };
  series: SeriesPilotage & { commissions: Record<string, string[]>; payouts: Record<string, string[]>; collected: Record<string, string[]> };
  equipment: MaterielPilotage;
  funnel: EntonnoirPilotage;
  relances: ResumeRelances;
  estimate: Estimation;
  prospects: ComptesProspects;
  leaderboard?: { partners: MembreDuClassement[]; agents: MembreDuClassement[] };
  attention?: { anomalies_open: number; contracts_ending: ContratQuiFinit[] };
  team?: MembreDeLEquipe[];
  contract?: ContratDuPartenaire;
  objective?: ProgressionObjectif | null;
}

/** L'accueil du réseau. ⚠ L'agent n'a ni `team`, ni `contract`, ni ce que le partenaire doit. */
export interface TableauEspace {
  period: PeriodeServeur;
  kpis: KpisPilotage;
  money: {
    earned: MontantCompare[];
    earned_by_origin: Record<"subscription" | "equipment", MontantCompare[]>;
    received: MontantCompare[];
    due_to_me: MontantDevise[];
    owed_to_agents?: MontantCompare[];
    paid_to_agents?: MontantCompare[];
    due_to_agents?: MontantDevise[];
  };
  series: SeriesPilotage & { earned: Record<string, string[]>; received: Record<string, string[]> };
  equipment: MaterielPilotage;
  funnel: EntonnoirPilotage;
  relances: ResumeRelances;
  estimate: Estimation;
  /** L'objectif du MOIS CALENDAIRE, quelle que soit la période choisie. */
  objective: ProgressionObjectif | null;
  prospects: ProspectsARappeler;
  team?: MembreDeLEquipe[];
  contract?: ContratDuPartenaire;
}


export type StatutProspect = "new" | "interested" | "follow_up" | "converted" | "lost";

/** Un prospect du carnet. `is_mine` à faux : celui d'un de mes agents, en lecture. */
export interface Prospect {
  id: string;
  shop_name: string;
  contact_name: string;
  phone: string;
  area: string;
  city: string;
  business_type: string;
  note: string;
  follow_up_on: string | null;
  status: StatutProspect;
  converted_organization: { id: string; name: string } | null;
  converted_at: string | null;
  created_at: string;
  updated_at: string;
  owner: { type: "partner" | "agent"; id: string; name: string };
  is_mine: boolean;
}

/** L'espace : ses prospects ouverts, et ceux à revoir aujourd'hui. */
export interface ProspectsARappeler {
  open: number;
  to_follow_up: number;
}

/** L'administration : des comptes seulement, jamais un nom. */
export interface ComptesProspects {
  created: number;
  converted: number;
  lost: number;
  conversion: number | null;
}

// ── Le matériel ──────────────────────────────────────────────────────────────

/** Le matériel d'un tableau de bord : ventes réglées par devise, appareils confiés. */
export interface MaterielPilotage {
  sales_settled: MontantCompare[];
  sales_settled_count: number;
  awaiting_payment: number;
  awaiting_over_7_days: number;
  units_held: number;
  stock_value: Array<{ currency: string; amount: string }>;
}

export type GenreArticle = "terminal" | "printer" | "other";

export interface ArticleMateriel {
  id: string;
  name: string;
  kind: GenreArticle;
  kind_label: string;
  description: string;
  is_active: boolean;
  /** Un prix par devise ; une devise absente : l'article ne s'y vend pas. */
  prices: Array<{ currency: string; amount: string }>;
  /** Appareils confiés (au réseau pour l'admin, à moi dans l'espace). */
  held_units: number | null;
  created_at: string;
}

export interface Detenteur {
  type: "partner" | "agent";
  id: string;
  name: string;
  is_active: boolean;
  partner: { id: string; name: string } | null;
}

export interface Detention {
  id: string;
  /** L'article et ses prix : ce que le détenteur peut vendre, et dans quelles devises. */
  item: { id: string; name: string; kind: GenreArticle; is_active: boolean; prices: Array<{ currency: string; amount: string }> };
  holder: Detenteur;
  units: number;
  updated_at: string;
}

export interface MouvementStock {
  id: string;
  created_at: string;
  item: { id: string; name: string; kind: GenreArticle; is_active: boolean };
  holder: Detenteur;
  units: number;
  balance_after: number;
  kind: string;
  kind_label: string;
  group_id: string | null;
  sale: { id: string; number: string } | null;
  reason: string;
  recorded_by: string | null;
  recorded_by_role: string;
  on_behalf: boolean;
}

export type StatutVente = "awaiting_payment" | "confirmed" | "cancelled";

export interface VenteMateriel {
  id: string;
  number: string;
  status: StatutVente;
  status_label: string;
  channel: "" | "admin_cash" | "mobile_money";
  channel_label: string | null;
  seller: Detenteur;
  /** `name` : ce qu'on affiche (la boutique liée, sinon le client libre) ; `free_name` : le client libre seul. */
  buyer: { organization: { id: string; name: string } | null; name: string; free_name: string; phone: string };
  currency: string;
  total: string;
  units: number;
  sold_at: string;
  confirmed_at: string | null;
  cancelled_at: string | null;
  outcome: string;
  created_at: string;
}

export interface PaiementMateriel {
  id: string;
  reference: string;
  amount: string;
  currency: string;
  operator: string;
  status: "pending" | "completed" | "failed";
  created_at: string;
  paid_at: string | null;
  failure_reason: string;
  initiated_by_role: string;
}

/** Une commission d'une vente : l'agent n'en lit que le montant (`kind`, `month`). */
export interface CommissionDeVente {
  amount: string;
  kind: string;
  month: string;
  creditor?: string;
  creditor_type?: "partner" | "agent";
  debtor?: string | null;
  basis?: string;
  rate?: string;
}

export interface VenteMaterielDetail extends VenteMateriel {
  lines: Array<{ item: { id: string; name: string; kind: GenreArticle }; units: number; unit_price: string; line_total: string }>;
  payments: PaiementMateriel[];
  commissions: CommissionDeVente[];
  note: string;
  cash_reference: string;
  declared_by?: string | null;
  declared_by_role: string;
  cancel_reason: string;
  cancelled_by_role: string;
  evaluated_at: string | null;
  /** Dans l'espace : ma vente, ou celle d'un de mes agents. */
  is_mine?: boolean;
}
