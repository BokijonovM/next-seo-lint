import { diagnoseJson } from "./json.js";
import type { PageData } from "./types.js";

export type Node = Record<string, unknown>;

/** Types Google treats as LocalBusiness: the subtypes listed on schema.org. */
const LOCAL_BUSINESS = new Set(
  `AccountingService AdultEntertainment AmusementPark AnimalShelter ArchiveOrganization ArtGallery Attorney AutoBodyShop AutoDealer AutoPartsStore AutoRental AutoRepair AutoWash AutomatedTeller AutomotiveBusiness Bakery BankOrCreditUnion BarOrPub BeautySalon BedAndBreakfast BikeStore BookStore BowlingAlley Brewery CafeOrCoffeeShop Campground Casino ChildCare ClothingStore ComedyClub ComputerStore ConvenienceStore DaySpa Dentist DepartmentStore Distillery DryCleaningOrLaundry Electrician ElectronicsStore EmergencyService EmploymentAgency EntertainmentBusiness ExerciseGym FastFoodRestaurant FinancialService FireStation Florist FoodEstablishment FurnitureStore GardenStore GasStation GeneralContractor GolfCourse GovernmentOffice GroceryStore HVACBusiness HairSalon HardwareStore HealthAndBeautyBusiness HealthClub HobbyShop HomeAndConstructionBusiness HomeGoodsStore Hospital Hostel Hotel HousePainter IceCreamShop InsuranceAgency InternetCafe JewelryStore LegalService Library LiquorStore LocalBusiness Locksmith LodgingBusiness MedicalBusiness MedicalClinic MensClothingStore MobilePhoneStore Motel MotorcycleDealer MotorcycleRepair MovieRentalStore MovieTheater MovingCompany MusicStore NailSalon NightClub Notary OfficeEquipmentStore Optician OutletStore PawnShop PetStore Pharmacy Physician Plumber PoliceStation PostOffice ProfessionalService PublicSwimmingPool RadioStation RealEstateAgent RecyclingCenter Resort Restaurant RoofingContractor SelfStorage ShoeStore ShoppingCenter SkiResort SportingGoodsStore SportsActivityLocation SportsClub StadiumOrArena Store TattooParlor TelevisionStation TennisComplex TireShop TouristInformationCenter ToyStore TravelAgency WholesaleStore Winery`.split(
    " ",
  ),
);

/** Event subtypes that happen at a time and place. Course instances and broadcasts are left out. */
const EVENT = new Set(
  `Event BusinessEvent ChildrensEvent ComedyEvent ConferenceEvent DanceEvent EducationEvent ExhibitionEvent Festival FoodEvent Hackathon LiteraryEvent MusicEvent SaleEvent ScreeningEvent SocialEvent SportsEvent TheaterEvent VisualArtsEvent`.split(
    " ",
  ),
);

export type CheckedType = "Product" | "BreadcrumbList" | "Event" | "JobPosting" | "LocalBusiness";

export function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

/** Type names without the schema.org prefix. */
export function typesOf(node: Node): string[] {
  return asArray(node["@type"])
    .filter((type) => typeof type === "string")
    .map((type) => type.replace(/^(https?:\/\/schema\.org\/|schema:)/i, ""));
}

export function checkedType(node: Node): CheckedType | null {
  const types = typesOf(node);
  if (types.includes("Product")) return "Product";
  if (types.includes("BreadcrumbList")) return "BreadcrumbList";
  if (types.includes("JobPosting")) return "JobPosting";
  if (types.some((type) => EVENT.has(type))) return "Event";
  if (types.some((type) => LOCAL_BUSINESS.has(type))) return "LocalBusiness";
  return null;
}

/** True when a property has a usable value. Zero is a value; an empty string or list is not. */
export function has(node: Node, key: string): boolean {
  const value = node[key];
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some((item) => item !== null && item !== undefined && item !== "");
  return true;
}

/** Items a page describes itself: top-level nodes, @graph, and a page's breadcrumb or main entity. */
export function pageEntities(page: PageData): Node[] {
  const entities: Node[] = [];
  const visit = (value: unknown) => {
    for (const node of asArray(value).filter(isNode)) {
      if (has(node, "@graph")) visit(node["@graph"]);
      if (has(node, "@type")) entities.push(node);
      visit(node["breadcrumb"]);
      visit(node["mainEntity"]);
    }
  };
  for (const text of page.jsonLd) if (!diagnoseJson(text)) visit(JSON.parse(text));
  return mergeById(entities);
}

/** Nodes with the same @id describe one thing, often split across several scripts. */
function mergeById(nodes: Node[]): Node[] {
  const byId = new Map<string, Node>();
  const merged: Node[] = [];
  for (const node of nodes) {
    const id = node["@id"];
    const known = typeof id === "string" ? byId.get(id) : undefined;
    if (known) {
      for (const [key, value] of Object.entries(node)) if (!has(known, key)) known[key] = value;
      continue;
    }
    const copy = { ...node };
    if (typeof id === "string") byId.set(id, copy);
    merged.push(copy);
  }
  // A node with only an @id and a @type is a reference to something described on another page.
  return merged.filter((node) => Object.keys(node).some((key) => !["@id", "@type", "@context"].includes(key)));
}

const first = (value: unknown): Node[] => asArray(value).filter(isNode);
const isReference = (node: Node) => has(node, "@id") && Object.keys(node).every((key) => key === "@id" || key === "@type");

/** Missing fields that Google lists as required, as property paths such as "offers.price". */
export function missingFields(node: Node, type: CheckedType): string[] {
  const missing: string[] = [];
  const need = (...keys: string[]) => {
    for (const key of keys) if (!has(node, key)) missing.push(key);
  };

  switch (type) {
    case "Product":
      need("name");
      if (!["offers", "review", "aggregateRating"].some((key) => has(node, key))) {
        missing.push("offers, review or aggregateRating");
      }
      missing.push(...offerFields(node), ...ratingFields(node), ...reviewFields(node));
      break;

    case "BreadcrumbList": {
      need("itemListElement");
      const items = first(node["itemListElement"]);
      items.forEach((item, index) => {
        const target = item["item"];
        if (!has(item, "position")) missing.push("itemListElement.position");
        if (!has(item, "name") && !(isNode(target) && has(target, "name"))) missing.push("itemListElement.name");
        // Google uses the page's own URL when the last item has none.
        if (!has(item, "item") && index < items.length - 1) missing.push("itemListElement.item");
      });
      break;
    }

    case "Event":
      need("name", "startDate", "location");
      for (const place of first(node["location"])) {
        const virtual = typesOf(place).includes("VirtualLocation");
        if (!virtual && !isReference(place) && !has(place, "address")) missing.push("location.address");
      }
      break;

    case "JobPosting": {
      need("title", "description", "datePosted", "hiringOrganization");
      const remote =
        asArray(node["jobLocationType"]).includes("TELECOMMUTE") && has(node, "applicantLocationRequirements");
      if (!has(node, "jobLocation") && !remote) missing.push("jobLocation");
      for (const place of first(node["jobLocation"])) {
        const addresses = first(place["address"]);
        if (!isReference(place) && !has(place, "address")) missing.push("jobLocation.address.addressCountry");
        if (addresses.some((address) => !isReference(address) && !has(address, "addressCountry"))) {
          missing.push("jobLocation.address.addressCountry");
        }
      }
      break;
    }

    case "LocalBusiness":
      need("name", "address");
      break;
  }
  return [...new Set(missing)];
}

function offerFields(node: Node): string[] {
  const missing: string[] = [];
  for (const offer of first(node["offers"])) {
    const types = typesOf(offer);
    if (types.includes("AggregateOffer")) {
      if (!has(offer, "lowPrice")) missing.push("offers.lowPrice");
      if (!has(offer, "priceCurrency")) missing.push("offers.priceCurrency");
    } else if (types.includes("Offer")) {
      const specified = first(offer["priceSpecification"]).some((spec) => isReference(spec) || has(spec, "price"));
      if (!has(offer, "price") && !specified) missing.push("offers.price");
    }
  }
  return missing;
}

function ratingFields(node: Node): string[] {
  const missing: string[] = [];
  for (const rating of first(node["aggregateRating"])) {
    if (isReference(rating)) continue;
    if (!has(rating, "ratingValue")) missing.push("aggregateRating.ratingValue");
    if (!has(rating, "ratingCount") && !has(rating, "reviewCount")) {
      missing.push("aggregateRating.ratingCount or reviewCount");
    }
  }
  return missing;
}

function reviewFields(node: Node): string[] {
  const missing: string[] = [];
  for (const review of first(node["review"])) {
    if (isReference(review)) continue;
    if (!has(review, "author")) missing.push("review.author");
    const ratings = first(review["reviewRating"]);
    if (!has(review, "reviewRating")) missing.push("review.reviewRating");
    else if (ratings.some((rating) => !isReference(rating) && !has(rating, "ratingValue"))) {
      missing.push("review.reviewRating.ratingValue");
    }
  }
  return missing;
}
