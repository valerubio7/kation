// Closed lists a client's data is chosen from. Values are stored as written.

export const IVA_CONDITIONS = [
	{ value: "final_consumer", label: "Consumidora final" },
	{ value: "monotributista", label: "Monotributista" },
	{ value: "registered", label: "Responsable inscripta" },
	{ value: "exempt", label: "Exenta" },
] as const;

// The 24 jurisdictions; stored and shown with the same name.
export const PROVINCES = [
	"Buenos Aires",
	"Ciudad Autónoma de Buenos Aires",
	"Catamarca",
	"Chaco",
	"Chubut",
	"Córdoba",
	"Corrientes",
	"Entre Ríos",
	"Formosa",
	"Jujuy",
	"La Pampa",
	"La Rioja",
	"Mendoza",
	"Misiones",
	"Neuquén",
	"Río Negro",
	"Salta",
	"San Juan",
	"San Luis",
	"Santa Cruz",
	"Santa Fe",
	"Santiago del Estero",
	"Tierra del Fuego",
	"Tucumán",
] as const;

export const DELIVERIES = ["pickup", "shipping"] as const;
export const MOVEMENT_KINDS = ["deposit", "payment", "refund"] as const;
export const MOVEMENT_METHODS = ["transfer", "cash"] as const;
export const MOVEMENT_STATUSES = ["pending", "credited"] as const;
