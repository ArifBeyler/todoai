// Photo → DayFrame pixel art via fal (master prompt in ../_shared/pixelStyle.ts).
//
// The photo arrives as a data URI and is passed straight to fal; this function
// never writes it to storage or the database. Only signed-in users (anonymous
// sessions included) can call it, since every call is a paid generation.
//
// Secrets: FAL_KEY, PIXEL_STYLE_REFERENCE_URL (public URL of the style image).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { getUserFromRequest } from "../_shared/auth.ts";
import { consumeDailyBudget } from "../_shared/budget.ts";
import {
  badRequest,
  corsHeaders,
  json,
  methodNotAllowed,
  serverError,
} from "../_shared/http.ts";
import {
  PIXEL_STYLE_ENDPOINT,
  PIXEL_STYLE_VERSION,
  pixelStyleInput,
} from "../_shared/pixelStyle.ts";

import profileReferences from "./profile-references.json" with { type: "json" };

import photoReferences from "./photo-references.json" with { type: "json" };

const DATA_URI = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
// ~3 MB of image bytes; the app sends a ≤1024px JPEG (~150–400 KB).
const MAX_DATA_URI_LENGTH = 4_000_000;

serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return methodNotAllowed();

  const { user, response } = await getUserFromRequest(request);
  if (response || !user) return response;

  let photo: unknown;
  let profileStyle: unknown;
  let photoStyle: unknown;
  try {
    ({ photo, profileStyle, photoStyle } = await request.json());
  } catch {
    return badRequest("invalid_json");
  }
  if (typeof photo !== "string" || photo.length > MAX_DATA_URI_LENGTH || !DATA_URI.test(photo)) {
    return badRequest("invalid_photo");
  }

  if (profileStyle !== undefined && photoStyle !== undefined) return badRequest("conflicting_styles");
  const style = profileStyle === undefined ? photoStyle : profileStyle;
  if (style !== undefined && (typeof style !== "string" || !Object.hasOwn(profileReferences, style))) {
    return badRequest("invalid_style");
  }
  const chosen = style as keyof typeof profileReferences | undefined;
  const falKey = Deno.env.get("FAL_KEY");
  const references = photoStyle ? photoReferences : profileReferences;
  const styleReference = chosen ? references[chosen] : Deno.env.get("PIXEL_STYLE_REFERENCE_URL");
  if (!falKey || !styleReference) return serverError("fal_not_configured");

  // Last gate before the paid fal call: one attempt from today's UTC budget.
  const overBudget = await consumeDailyBudget(user.id, "stylize_photo");
  if (overBudget) return overBudget;

  try {
    const res = await fetch(`https://fal.run/${PIXEL_STYLE_ENDPOINT}`, {
      method: "POST",
      headers: {
        Authorization: `Key ${falKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...pixelStyleInput(photo, styleReference),
        ...(photoStyle && { prompt: "Redraw the entire first photograph in the visual medium and character design of the second reference. Preserve composition, people, identities, actions, setting, props, light, and camera angle. Apply the chosen medium to every surface. No portrait crop, extra people, panels or text." }),
        ...(profileStyle && { prompt: "Create one avatar portrait of the person in image one. Match the rendering medium, shapes, proportions, colors and finish of the character sheet in image two. Keep the first person’s distinctive features, hairstyle, expression, skin tone and outfit. Center the head and shoulders against a simple background. Single portrait, no sheet, lettering or border." }),
      }),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error("fal_failed", res.status, detail);
      return serverError("generation_failed", { status: res.status });
    }
    const data = await res.json();
    const imageUrl: unknown = data?.images?.[0]?.url;
    if (typeof imageUrl !== "string") return serverError("generation_empty");
    return json({ imageUrl, profileStyle, photoStyle, styleVersion: PIXEL_STYLE_VERSION });
  } catch (error) {
    console.error("fal_request_error", error);
    return serverError("generation_failed");
  }
});
