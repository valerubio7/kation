import { expect, test } from "bun:test";
import { articleToOpen } from "./search";

const a = (id: string, code: string) => ({ id, code });

test("Enter opens the article whose code matches exactly, ignoring case", () => {
	expect(
		articleToOpen([a("1", "VES-001"), a("2", "VES-0012")], " ves-001 "),
	).toBe("1");
});

test("Enter opens the only result", () => {
	expect(articleToOpen([a("7", "JEA-001")], "jean")).toBe("7");
});

test("Enter opens nothing when there are several results or none", () => {
	expect(articleToOpen([a("1", "CAM-001"), a("2", "JEA-001")], "jean")).toBe(
		undefined,
	);
	expect(articleToOpen([], "zapato")).toBe(undefined);
	expect(articleToOpen([a("1", "VES-001")], "  ")).toBe(undefined);
});
