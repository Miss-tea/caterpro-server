import { db } from "./db.js";

const email = process.argv[2];
if (!email) {
  console.log("Usage: node seed-packages.mjs manager@email.com");
  process.exit(1);
}

// Each dish is [name, food category, short description]
const packs = [
  ["Gaye Holud Courtyard", "Wedding Catering", 650, 80, "A bright yellow-evening spread with pitha, chaat and light mains.",
    [["Fuchka counter", "Starter", "Crisp shells with tamarind water"], ["Bhapa pitha", "Snack", "Steamed rice cake with date molasses"], ["Morog polao", "Main", "Fragrant rice with chicken"], ["Jilapi", "Dessert", "Fried fresh and dipped in syrup"]]],
  ["Royal Biye Feast", "Wedding Catering", 950, 150, "The full wedding table, served the old Dhaka way.",
    [["Kacchi biryani", "Main", "Mutton and potato cooked on dum"], ["Chicken roast", "Main", "Rich, mildly sweet gravy"], ["Jali kebab", "Starter", "Egg-netted beef kebab"], ["Borhani", "Drink", "Spiced yoghurt drink"], ["Firni", "Dessert", "Set in clay cups"]]],
  ["Boardroom Lunch Box", "Corporate Catering", 320, 20, "Packed, tidy lunches that arrive ready to eat.",
    [["Vegetable fried rice", "Main", "Light and not oily"], ["Chilli chicken", "Main", "Medium spice"], ["Green salad", "Side", "Cucumber, carrot and lemon"], ["Bottled water", "Drink", "One per guest"]]],
  ["Conference High Tea", "Corporate Catering", 260, 30, "Finger food that works while people are standing and talking.",
    [["Chicken sandwich", "Snack", "Cut into halves"], ["Vegetable samosa", "Snack", "Two per guest"], ["Mini pastry", "Dessert", "Assorted flavours"], ["Milk tea", "Drink", "Served hot"]]],
  ["Little Star Birthday", "Birthday Catering", 450, 25, "Mild, colourful food that children will actually finish.",
    [["Chicken nuggets", "Starter", "With tomato sauce"], ["Chicken polao", "Main", "Mild spice"], ["Fruit custard", "Dessert", "Served chilled"], ["Mango juice", "Drink", "One glass per guest"]]],
  ["Rooftop Grill Night", "Outdoor Catering", 780, 40, "A live grill on your roof or lawn.",
    [["Chicken tikka", "Starter", "Grilled on charcoal"], ["Beef seekh kebab", "Main", "Made at the grill"], ["Butter naan", "Side", "Baked fresh"], ["Lemon mint cooler", "Drink", "Served with ice"]]],
  ["Winter Pitha Utsob", "Outdoor Catering", 380, 50, "A winter evening stall with pitha made in front of your guests.",
    [["Chitoi pitha", "Snack", "With mustard and dried fish bharta"], ["Bhapa pitha", "Snack", "Coconut and molasses"], ["Patishapta", "Dessert", "Rolled crepe with kheer"], ["Masala tea", "Drink", "In clay cups"]]],
  ["Family Dawat", "Family Gathering Catering", 550, 15, "Home-style dishes for a relaxed family lunch.",
    [["Plain polao", "Main", "Aromatic chinigura rice"], ["Beef bhuna", "Main", "Slow cooked"], ["Rui fish curry", "Main", "Light mustard gravy"], ["Dal and salad", "Side", "Everyday favourites"], ["Mishti doi", "Dessert", "Sweet yoghurt"]]],
];

const user = await db.collection("user").findOne({ email: email.toLowerCase() });
if (!user || user.role !== "manager") {
  console.log("No manager account found with that email. Set its role to manager first.");
  process.exit(1);
}
const managerId = String(user._id);
const col = db.collection("packages");

for (const [name, category, pricePerPerson, minGuests, description, dishes] of packs) {
  await db.collection("categories").updateOne(
    { name: category },
    { $setOnInsert: { name: category, createdAt: new Date() }, $set: { isDeleted: false } },
    { upsert: true },
  );
  if (await col.findOne({ name, managerId, isDeleted: { $ne: true } })) {
    console.log("Already there:", name);
    continue;
  }
  await col.insertOne({
    name, category, pricePerPerson, minGuests, description, image: "",
    menu: dishes.map(([n, foodCategory, d]) => ({ name: n, foodCategory, description: d, image: "" })),
    published: true, managerId, managerActive: user.status !== "inactive", isDeleted: false, createdAt: new Date(),
  });
  console.log("Added:", name);
}
process.exit(0);
