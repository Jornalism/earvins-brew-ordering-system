# Local test catalog / duplicate review — Phase 4B.5

Preparation only. No database import or Storage upload is authorized. Every price is PHP 1.00, unapproved and preview-only. No ordering controls are enabled.

## Counts

{
  "sourceImages": 118,
  "uniqueImageContents": 114,
  "exactDuplicateFiles": 4,
  "normalizedDuplicateNameGroups": 6,
  "duplicateNameExcess": 6,
  "proposedEntries": 108,
  "assignedUniqueImages": 113,
  "unresolvedUniqueImages": 1,
  "identityReviewEntries": 42
}

## Normalized duplicate names

- bibingka: bibingka 2.png; bibingka.png
- hot americano: hot americano 1.png; hot americano.png
- iced biscoff latte: iced biscoff latte 1.jpg; iced biscoff latte.jpg
- iced caramel macchiato delight: Iced caramel macchiato delight (1).png; Iced caramel macchiato delight.png
- iced nutella latte: iced nutella latte 1.jpg; iced nutella latte.jpg
- iced sea salt latte close up: Iced sea salt latte close-up (1).png; Iced sea salt latte close-up.png

## Exact image duplicates

- Iced caramel macchiato delight.png → Iced caramel macchiato delight (1).png. Identical decoded image contents; one catalog entry.
- Iced sea salt latte close-up.png → Iced sea salt latte close-up (1).png. Identical decoded image contents; one catalog entry.
- bibingka.png → bibingka 2.png. Identical decoded image contents; one catalog entry.
- walnut muffin.png → banana muffin.png. Identical pixels do not prove identical recipe: banana/walnut naming conflict requires owner review.

## Grouped alternate photos (not extra products)

- Hot Cappuccino: P034 Frothy cappuccino in Earvin_s Brew cup.png; P111 Untitled design.png. Named and untitled hot cappuccino exports show the same cup (white-composite PSNR 44.55 dB)
- Hot Americano: P040 hot americano 1.png; P041 hot americano.png. Same source-supported named product, duplicate export or camera view; retain all photos
- Iced Americano: P049 Iced Americano from Earvin_s Brew.png; P050 iced americano-grab.jpg; P051 iced americano.jpg. Same source-supported named product, duplicate export or camera view; retain all photos
- Nutella Cookie: P088 nutella cookie.png; P087 nutella cookie less than 2mb.jpg. Same source-supported named product, duplicate export or camera view; retain all photos

## Deliberately separate presentation review entries

Iced Biscoff Latte P052/P053/P054; Iced Cappuccino P056/P057; Iced Dark Mocha P061/P062; Iced White Mocha P074/P075. Topping/foam differences are visible; the owner must decide separate products versus options/alternates. No extra option prices are invented.

Red Velvet Muffin P099 is restored as a flagged filename-supported identity review entry, not an asserted flavor. Untitled P111 is the same visible Hot Cappuccino cup as P034, retained as an alternate. Cookies and Cream Croffle P024 shows a drink and remains unresolved, not discarded.

## Complete proposed list


### Coffee

- Cold Brew — 99fe8426-0b70-579f-a482-cd2b190de4b8 — P022
- Dark Mocha Frost — 2f47df16-bfb4-50b9-8668-d57fcc7ba5cc — P027 — REVIEW REQUIRED
- Hot Cappuccino — 43236afc-76f9-5b98-b054-8b078e24d97d — P034, P111 — REVIEW REQUIRED
- Hazelnut Latte — 1ac6dbaf-54f9-54b3-b8bb-258c3e36f152 — P039 — REVIEW REQUIRED
- Hot Americano — 295c8234-5ad4-5661-b428-3a20c6152969 — P040, P041
- Hot Caramel Macchiato — d4187386-725e-5dbb-876c-776c3b80bbf0 — P042
- Hot Dark Mocha — 68c6d5a2-1256-516a-936d-00c7027b5843 — P043
- Hot Latte — b066327f-0090-56d2-b9c8-354e9c9ded5f — P044
- Hot Sea Salt Latte — 0e1d57c4-7392-59d4-940e-6d55267222f2 — P045
- Hot Spanish Latte — 56ef565d-b05a-5630-b9a5-e6c929b99f61 — P046
- Hot Vietnamese Latte — e88e0ae3-1cd6-516b-bcfa-014c54c4edca — P047
- Hot White Mocha — 3c13ec5d-2835-55b6-aac9-ae68b2e9e3cd — P048
- Iced Americano — d3b4f94f-44a4-5dc4-a63a-f099cd4b2c21 — P049, P050, P051
- Iced Biscoff Latte — photo P052 (presentation review) — f49106e3-72b7-50bd-b7a0-92d6499a8c45 — P052 — REVIEW REQUIRED
- Iced Biscoff Latte — photo P053 (presentation review) — 92f2c077-b2a0-58c1-aacb-24c9c90a0479 — P053 — REVIEW REQUIRED
- Iced Biscoff Latte — photo P054 (presentation review) — 49ff108d-dd14-5657-b93e-3e4b171c13c2 — P054 — REVIEW REQUIRED
- Blended Coffee Jelly — 6616d2ae-a2f1-535f-866b-dda62ec05bbf — P055 — REVIEW REQUIRED
- Iced Cappuccino — photo P056 (presentation review) — fe0dc64a-dc70-5c87-bfb7-85c5a774e80d — P056 — REVIEW REQUIRED
- Iced Cappuccino — photo P057 (presentation review) — c36ac7f1-d6f3-5cb6-b7d4-0040fb08f4db — P057 — REVIEW REQUIRED
- Iced Caramel Macchiato — photo P058 (presentation review) — d75160ac-ae11-5e95-b644-cb304a55ebb4 — P058 — REVIEW REQUIRED
- Iced Caramel Macchiato — photo P059 (presentation review) — 69c4bb5a-2e35-56b3-a268-6d4c25fbbbdb — P059 — REVIEW REQUIRED
- Iced Coffee Jelly — 64a2c83c-c3d1-5f19-9303-765b3a24893b — P060 — REVIEW REQUIRED
- Iced Dark Mocha — photo P061 (presentation review) — 574bfb9c-911f-5e7d-b4ea-5c5354275414 — P061 — REVIEW REQUIRED
- Iced Dark Mocha — photo P062 (presentation review) — 9141d87f-4def-51ab-9168-2c58e5c2ffb1 — P062 — REVIEW REQUIRED
- Iced Hazelnut Latte — 75deef4e-8e7b-5a40-a626-0c0ee4978372 — P063
- Iced Latte — photo P064 (presentation review) — 476d25c5-8601-50ef-ab69-bae70e8358d2 — P064 — REVIEW REQUIRED
- Iced Latte — photo P065 (presentation review) — be3e0d03-8381-5e6a-9d8b-5abe6d97bae5 — P065 — REVIEW REQUIRED
- Iced Nutella Latte — photo P067 (presentation review) — a6eabe0b-ab0c-5f2f-ab7c-6c50406d5001 — P067 — REVIEW REQUIRED
- Iced Nutella Latte — photo P068 (presentation review) — a804510d-7534-5b34-86de-a296f18b9521 — P068 — REVIEW REQUIRED
- Iced Nutella Latte — photo P069 (presentation review) — 424209d6-4699-5aaf-8d0e-7b99a1bafc47 — P069 — REVIEW REQUIRED
- Iced Sea Salt Latte — 7068c125-6187-5350-891f-8443e27107ad — P070
- Iced Spanish Latte — 4f3f934b-2a43-543c-8649-dbad40dbd649 — P071
- Vanilla Cold Brew — 1ef7a313-d2b1-57f4-8d35-00a699b29dbb — P072
- Iced Vietnamese Latte — 2ae30bc6-9ab6-52e3-bdc4-8c96b7f947d8 — P073 — REVIEW REQUIRED
- Iced White Mocha — photo P074 (presentation review) — e887c173-01c8-5d37-8ee8-83770c8fec24 — P074 — REVIEW REQUIRED
- Iced White Mocha — photo P075 (presentation review) — f09a166c-650b-5f5a-9f0a-56257a67f35f — P075 — REVIEW REQUIRED
- Java Chip Frost — d0b83871-2c87-5c3c-88be-700b92a18259 — P076 — REVIEW REQUIRED
- Vietnamese Coconut Latte — 6d978e25-dd49-5c93-8d54-0170508efc95 — P112
- Vietnamese Egg Coffee — a822905e-4947-5fb8-bde0-f2a98d3eda64 — P113

### Non-coffee

- Biscoff Milk — ef637cc2-d7d0-5467-ab81-53d7efe72384 — P009 — REVIEW REQUIRED
- Blueberry Yogurt Frost — f4bf46e7-062b-5c0a-8b9d-595c8820bbe9 — P012
- Cookies and Cream Frost — 1d7481c0-8506-5794-8277-feb064a42310 — P025
- Cucumber Soda — 22b57b4c-87d6-5fa7-8290-36b3bfc9a595 — P026
- Green Apple Soda — d2ae8eac-ab73-5326-ab7f-914859a6f106 — P035
- Iced Matcha Latte — e6970f60-383f-5247-9129-6f1bba4289ce — P066 — REVIEW REQUIRED
- Lemon Fruit Soda — 625a47a0-5a04-5415-9c81-567063aa9ea1 — P077
- Lychee Soda — a196159c-5af5-528c-a811-775ab2b3f6a4 — P078
- Mango Soda — bc89c586-7a31-511e-a564-e0747960dd92 — P079
- Matcha Egg Creme — fa152e68-a90d-5257-84a8-958b4a43da5f — P082
- Matcha Frost — 1a8c301c-3adc-587b-8b4a-c5c020e3b621 — P083
- Matcha Latte — 3889ff5f-d9cb-5cc1-858b-fc120f04b77e — P084 — REVIEW REQUIRED
- Milo Dinosaur — 3ea559cf-54e8-5b89-a9cb-21fecf282dc9 — P085
- Mixed Berries Yogurt Frost — 5736d6fa-8f1f-550e-baaa-1ef77fe8232d — P086
- Nutty Choco Frost — 1f653470-df05-5fa4-90c3-b270c9487049 — P090 — REVIEW REQUIRED
- Peach Mango Soda — aeca5523-4714-5b2e-91e2-2d2655e055d3 — P092
- Blueberry Soda — 66053a74-f246-562e-b42c-7d71c854b58f — P096
- Strawberries and Cream Frost — 0f980f99-8c9b-532e-a5c6-aa319498297c — P101
- Strawberry and Matcha — 887c699f-1e7a-574e-8d72-b4840ec137f7 — P102
- Strawberry Soda — b87b8acd-ed1f-5b9c-8397-c1e27643bd28 — P103
- Ube Latte — 5834cb3b-95ff-5060-9bb0-6fc906802f10 — P108 — REVIEW REQUIRED
- Ube Milk — 4957b26b-d384-53eb-b806-915283508beb — P109 — REVIEW REQUIRED

### Pastries

- Banana Bread with Chocolate Chips — 3b82e1c4-f439-5303-bd99-8a3eabf43f2e — P002
- Banana Bread — 33bb11eb-2728-5df2-8149-1534fd0988ae — P003
- Banana / Walnut Muffin — name review — 61421626-5c2e-584e-8cf4-46b2a540e168 — P004 — REVIEW REQUIRED
- Banana Walnut Muffin — 5ee77d20-7307-597a-885b-2db339bcecd4 — P005 — REVIEW REQUIRED
- Banana Walnut Waffle — 5703110e-c0e3-5237-88cf-57e86a5e242f — P006
- Bibingka — 9ac62468-c769-53f1-ad14-cad467e33da0 — P007
- Biscoff Cookie — 8c94637c-6da9-587f-b428-aa9200b5ab95 — P008
- Biscoff Waffle — 44cc9120-d288-5064-ad3c-88f46aae49fc — P010
- Blueberry Muffin — 37723044-a5b6-5f22-b024-66ebe13ad567 — P011
- Butter Croissant — 02900c7a-bfa7-54a0-952b-5a0eb78c3473 — P013
- Caramel Waffle — 18210a0e-a90e-55cd-8c1e-34c7023fa652 — P014
- Cheese Roll — eb624e04-d97e-58f0-b8d3-484eded882cc — P015
- Chocolate Chip Muffin — 0929be57-0394-5eff-9758-945c5ceb89a3 — P016
- Chocolate Muffin — bcd376c9-684b-5aa7-9988-d3d31fa11375 — P017 — REVIEW REQUIRED
- Chocolate Chip Cookie — 3c800bba-6e18-52ef-a796-5a7719842954 — P018
- Chocolate Chip Waffle — 3053d9cb-d800-5b7a-b6cc-456cc5ca5363 — P019
- Cinnamon Roll — 63a67de9-a7d8-53f1-ad08-4c6b6089df54 — P020
- Cookie a la Mode — adafb36f-6c3d-56d7-a123-e808ded4281d — P023
- Double Chocolate Cookie — photo P028 (presentation review) — 90d3af9f-720c-5ee7-9cec-aad3026d5562 — P028 — REVIEW REQUIRED
- Double Chocolate Cookie — photo P029 (presentation review) — dc396669-5c7f-5214-bd37-3d86f2633e17 — P029 — REVIEW REQUIRED
- Double Chocolate Muffin — 0a995bc3-5333-52b0-9847-ee68d19a9900 — P030 — REVIEW REQUIRED
- Dubai Brownie — photo P031 (presentation review) — f97f3a78-b39e-531c-9f5e-2c5b2ff768b6 — P031 — REVIEW REQUIRED
- Dubai Brownie — photo P032 (presentation review) — 0b3b5495-67c9-5efd-8acd-c786c22db91f — P032 — REVIEW REQUIRED
- Ensaymada — 114eb57a-9616-53bf-b995-6081377e5b91 — P033
- Matcha Cake — a07f59be-3816-5e02-9a84-78281b65f684 — P080
- Matcha Cookie — 47260f63-3fac-56fe-bcab-4d73fcec78b0 — P081
- Nutella Cookie — 4cd9e27e-d1d7-5602-9e35-364d2559a104 — P088, P087
- Nutella Waffle — 39124a1b-dee3-5ed8-a715-8d6da11a44f4 — P089
- Pain au Chocolat — 853b43ea-33ab-5b59-8c10-283a105821c7 — P091
- Pistachio Cookie — ee2f5d5e-354e-5016-8439-cc5d284751b8 — P093
- Pistachio Cake — 0b4aa158-903e-5150-a37f-93a7329439eb — P094
- Pistachio Croffle — 707e94a4-a96c-5b0b-912b-c432270243ce — P095
- Red Muffin — b326f8cf-ed43-51a8-81f0-61c6fa34e0d7 — P097 — REVIEW REQUIRED
- Red Velvet Cookie — ea46b70d-d07f-558c-a856-ac3463dfa559 — P098
- S'mores Cookie — 21a8bd7a-fee7-591b-9cb7-8d0b6e2954f3 — P100
- Strawberry Muffin — 3a33799e-bb40-5da8-9340-91daeaa3d91d — P104 — REVIEW REQUIRED
- Sugar Waffle — 83bebe4f-3d66-5a6a-97a8-9803f4476874 — P105
- Ube White Chocolate Cookie — 0679f6ac-1c99-55eb-8f4e-3bf356fb527b — P110 — REVIEW REQUIRED
- White Chocolate Cookie — 178b61b6-3d12-5ef1-b092-460fba6caf5e — P114
- Red Velvet Muffin — identity review — 36d61296-a258-51ae-a891-0993618ee3fa — P099 — REVIEW REQUIRED

### Sandwiches

- Bacon and Cheese Croissant — dc69e67e-1485-5032-8078-06a0de88e0dc — P001
- Clubhouse Sandwich — f418818d-9235-5c78-8a23-05f91dcf328a — P021
- Grilled Cheese — aa1f211c-bff5-5db5-9ee5-de429ab71c67 — P036
- Grilled Ham and Cheese — 0d41054d-578b-5991-9b59-c1b3e513d9ac — P037 — REVIEW REQUIRED
- Ham and Cheese Croissant — b15e69e3-6c70-51d6-ab07-c24be65f676d — P038
- Tuna Croissant — c58af6e8-4c45-506a-8750-3a9e2ca29227 — P106
- Tuna Sandwich — f6ee38fc-e97a-54f8-902a-91fa77aecd22 — P107

### Pasta

No source-supported products; category retained empty.

### Meals

No source-supported products; category retained empty.

### Add-ons

No source-supported products; category retained empty.

## Specific identity confirmations

- Banana / Walnut Muffin — name review: Banana Muffin / Walnut Muffin: identical pixels have conflicting filenames; approve one exact identity or explain separate SKUs. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Banana Walnut Muffin: Confirm this is a separate product from the banana/walnut duplicate image. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Biscoff Milk: Source filename says biscoff mik; confirm Milk spelling, recipe and coffee/noncoffee category. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Chocolate Muffin: Confirm Chocolate Muffin and Double Chocolate Muffin are separate recipes/SKUs. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Dark Mocha Frost: Confirm coffee content/category rather than assume from Mocha name. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Double Chocolate Cookie — photo P028 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Double Chocolate Cookie — photo P029 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Double Chocolate Muffin: Confirm distinct from Chocolate Muffin. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Dubai Brownie — photo P031 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Dubai Brownie — photo P032 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Hot Cappuccino: P111 is now retained as a visually equivalent Hot Cappuccino alternate; owner image approval still pending. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Grilled Ham and Cheese: Primary filename says grilled ham and cheese; do not silently substitute the design Ham Sandwich name/recipe. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Hazelnut Latte: Hot serving suggested by paper cup; confirm exact name and whether separate from Iced Hazelnut Latte. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Biscoff Latte — photo P052 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Biscoff Latte — photo P053 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Biscoff Latte — photo P054 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Blended Coffee Jelly: Confirm blended and unblended Coffee Jelly are separate SKUs, rather than an option. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Cappuccino — photo P056 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Cappuccino — photo P057 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Caramel Macchiato — photo P058 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Caramel Macchiato — photo P059 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Coffee Jelly: Confirm distinction from Blended Coffee Jelly. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Dark Mocha — photo P061 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Dark Mocha — photo P062 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Latte — photo P064 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Latte — photo P065 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Matcha Latte: Primary filename says Iced Matcha Latte; retain demo alias only for reconciliation, not approval. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Nutella Latte — photo P067 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Nutella Latte — photo P068 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Nutella Latte — photo P069 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced Vietnamese Latte: Primary filename says iced vietnamese latte; confirm whether this is the same recipe as design/demo Vietnamese Coffee. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced White Mocha — photo P074 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Iced White Mocha — photo P075 (presentation review): Different visible recipe/topping/foam presentation; separate review entry, not an approved SKU or a priced customization. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Java Chip Frost: Confirm coffee content/category rather than assume from Java name. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Matcha Latte: Hot serving inferred from cup, not explicit in filename; confirm Matcha Latte name and serving. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Nutty Choco Frost: Coffee content is not established; confirm category. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Red Muffin: Red Muffin is the primary filename-based name; Red Velvet flavor is Unverified. P099 is a separate flagged temporary identity-review entry, not an assigned alternate. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Strawberry Muffin: Source filename only says strawberry; muffin type inferred visually. Confirm exact name. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Ube Latte: Confirm coffee content and distinction from Ube Milk. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Ube Milk: Confirm distinction from Ube Latte; photo does not establish stock or sweetness choices. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Ube White Chocolate Cookie: Source filename only says ube white choco; Cookie type inferred visually. Confirm exact name. Owner approval of exact identity, category, price, stock and image selection required No selectable options inferred from toppings or cup appearance
- Red Velvet Muffin — identity review: Meaningful filename retained, but photo resembles a dark berry muffin. Not an approved flavor; do not merge with Red Muffin or Blueberry Muffin.

## Import preview / approval gate

108 proposed records, 7 categories, 108 selected primary images; 5 alternate unique images, 4 exact-copy files, 1 unresolved image. All 114 existing WebPs and all originals are preserved. Eight configurable table numbers remain a separate, unexecuted plan.

Generator is deterministic and offline; --apply is rejected. UUIDs from the prior proposal are retained; new presentation/review UUIDs are deterministic. This file is not a production seed. A future importer must compare complete records and image hashes, no-op on exact matches, reject conflicts, transact database changes and resume uploads only after rechecking live permissions. No importer is executed or enabled in this phase.

Production protection NOW: the preview is file-only, localhost/flag-gated, has disabled ordering controls, no checkout API call, and no catalog insertion. JSON flags are NOT database enforcement. The current product schema has no owner-price-approval field; before any real checkout connection or production import, approve a database/server approval gate rejecting placeholder/unapproved prices. PHP 1 alone cannot establish whether a price is approved. Do not reuse this manifest as a production seed.

Additional unmerged review groups: Double Chocolate Cookie P028/P029 (white-chip versus dark-chip appearance); Dubai Brownie P031/P032 (different texture/presentation); Iced Caramel Macchiato P058/P059 (foam/presentation); Iced Latte P064/P065 (foam/layering); Iced Nutella Latte P067/P068/P069 (foam/art/layering). These may be the same recipes, but are not automatically merged while uncertain. Branding alone was not used to separate entries.
