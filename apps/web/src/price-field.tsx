import { FieldError, rise } from "./form";
import { parsePrice, priceText } from "./settings";

// An optional price field: "$" in front, empty means no price.
export function PriceField({
	id,
	label,
	index,
	hint,
	placeholder,
	value,
	error,
	inputRef,
	onChange,
	onBlur,
}: {
	id: string;
	label: string;
	index: number;
	hint: string;
	placeholder?: string;
	value: string;
	error?: string;
	inputRef?: React.Ref<HTMLInputElement>;
	onChange: (value: string) => void;
	onBlur: () => void;
}) {
	return (
		<div className="k-fld k-rv" style={rise(index)}>
			<label className="k-lbl" htmlFor={id}>
				{label} <span className="k-opt">(opcional)</span>
			</label>
			<span className="k-pre">
				<i aria-hidden="true">$</i>
				<input
					ref={inputRef}
					className="k-in"
					id={id}
					placeholder={placeholder}
					type="text"
					inputMode="numeric"
					autoComplete="off"
					aria-describedby={`${id}-e ${id}-h`}
					aria-invalid={!!error}
					value={value}
					onChange={(e) => onChange(e.target.value)}
					onBlur={onBlur}
				/>
			</span>
			<FieldError id={`${id}-e`} message={error} />
			<p className="k-hint" id={`${id}-h`}>
				{hint}
			</p>
		</div>
	);
}

export const NO_PRICE_HINT =
	"Si todavía no lo sabés, dejalo vacío: queda “Sin precio”.";
export const OUTLET_HINT = "Para las prendas que pasen al outlet.";

// On leaving the field: a valid price is tidied with dots, a bad one gets its error.
export function checkPrice(text: string): { text: string; error?: string } {
	const r = parsePrice(text);
	if ("error" in r) return { text, error: r.error };
	return { text: r.price === null ? "" : priceText(r.price) };
}
