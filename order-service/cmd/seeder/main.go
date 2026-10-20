package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"math/rand"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
	_ "github.com/lib/pq"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}

const (
	// Pre-hashed bcrypt for "Password123!" to keep seeder instantaneous
	bcryptPasswordHash = "$2a$10$nU9GZ1ypwBB/v5IbdK5lLuVzbqo3leKPYHgRvLxYi0ExrTwYs8Xp6"
)

type TerritorySeed struct {
	ID   string
	Name string
}

func main() {
	log.Println("==========================================================")
	log.Println("🚀 RouteForce High-Scale Enterprise Seeder (Phase 9)")
	log.Println("==========================================================")

	dbURL := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/routeforce?sslmode=disable")
	mongoURI := getEnv("MONGODB_URI", "mongodb://localhost:27017")

	// 1. Connect to PostgreSQL
	pgDB, err := sql.Open("postgres", dbURL)
	if err != nil {
		log.Fatalf("Failed to open Postgres: %v", err)
	}
	defer pgDB.Close()

	if err := pgDB.Ping(); err != nil {
		log.Fatalf("Failed to connect to Postgres: %v", err)
	}
	log.Println("✅ Connected to PostgreSQL successfully")

	// 2. Connect to MongoDB
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	mongoClient, err := mongo.Connect(ctx, options.Client().ApplyURI(mongoURI))
	if err != nil {
		log.Fatalf("Failed to connect to MongoDB: %v", err)
	}
	defer mongoClient.Disconnect(context.Background())

	if err := mongoClient.Ping(ctx, nil); err != nil {
		log.Fatalf("MongoDB ping failed: %v", err)
	}
	log.Println("✅ Connected to MongoDB successfully")
	mongoDB := mongoClient.Database("routeforce")

	// ------------------------------------------------------------------------
	// STEP 1: Seed 10 Territories
	// ------------------------------------------------------------------------
	territories := []TerritorySeed{
		{ID: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", Name: "Wilayah Bandung Timur"},
		{ID: "a1eebc99-9c0b-4ef8-bb6d-6bb9bd380a12", Name: "Wilayah Bandung Barat"},
		{ID: "a2eebc99-9c0b-4ef8-bb6d-6bb9bd380a13", Name: "Wilayah Bandung Selatan"},
		{ID: "a3eebc99-9c0b-4ef8-bb6d-6bb9bd380a14", Name: "Wilayah Bandung Utara"},
		{ID: "a4eebc99-9c0b-4ef8-bb6d-6bb9bd380a15", Name: "Wilayah Bandung Pusat"},
		{ID: "a5eebc99-9c0b-4ef8-bb6d-6bb9bd380a16", Name: "Wilayah Kota Cimahi"},
		{ID: "a6eebc99-9c0b-4ef8-bb6d-6bb9bd380a17", Name: "Wilayah Kab. Sumedang"},
		{ID: "a7eebc99-9c0b-4ef8-bb6d-6bb9bd380a18", Name: "Wilayah Kab. Garut"},
		{ID: "a8eebc99-9c0b-4ef8-bb6d-6bb9bd380a19", Name: "Wilayah Kab. Tasikmalaya"},
		{ID: "a9eebc99-9c0b-4ef8-bb6d-6bb9bd380a20", Name: "Wilayah Kab. Cianjur"},
	}

	log.Printf("Seeding %d Territories...", len(territories))
	for _, t := range territories {
		_, err := pgDB.Exec(`
			INSERT INTO territory (id, name, created_at)
			VALUES ($1, $2, NOW())
			ON CONFLICT (id) DO NOTHING;
		`, t.ID, t.Name)
		if err != nil {
			log.Fatalf("Failed to seed territory %s: %v", t.Name, err)
		}
	}
	log.Println("✅ Territories seeded.")

	// ------------------------------------------------------------------------
	// STEP 2: Seed 50+ Sales Reps (5 per territory) + Supervisors & Warehouses
	// ------------------------------------------------------------------------
	log.Println("Seeding 50 Sales Reps across territories...")
	type StaffSeed struct {
		ID          string
		TerritoryID string
		Name        string
		Email       string
		Role        string
	}

	var allReps []StaffSeed
	// Preserve default Budi and Agus
	allReps = append(allReps, StaffSeed{
		ID:          "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		TerritoryID: territories[0].ID,
		Name:        "Budi Sales",
		Email:       "sales@routeforce.local",
		Role:        "sales_rep",
	})
	allReps = append(allReps, StaffSeed{
		ID:          "b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a26",
		TerritoryID: territories[1].ID,
		Name:        "Agus Sales Barat",
		Email:       "sales.west@routeforce.local",
		Role:        "sales_rep",
	})

	repCounter := 1
	territoryRepsMap := make(map[string][]string)
	territoryRepsMap[territories[0].ID] = append(territoryRepsMap[territories[0].ID], allReps[0].ID)
	territoryRepsMap[territories[1].ID] = append(territoryRepsMap[territories[1].ID], allReps[1].ID)

	for tIdx, t := range territories {
		needed := 5
		if tIdx == 0 || tIdx == 1 {
			needed = 4
		}
		for i := 1; i <= needed; i++ {
			repID := uuid.New().String()
			repEmail := fmt.Sprintf("sales%d@routeforce.local", repCounter)
			repName := fmt.Sprintf("Sales Rep %s #%d", strings.TrimPrefix(t.Name, "Wilayah "), i)
			allReps = append(allReps, StaffSeed{
				ID:          repID,
				TerritoryID: t.ID,
				Name:        repName,
				Email:       repEmail,
				Role:        "sales_rep",
			})
			territoryRepsMap[t.ID] = append(territoryRepsMap[t.ID], repID)
			repCounter++
		}
	}

	for _, rep := range allReps {
		var actualID string
		err := pgDB.QueryRow(`
			INSERT INTO staff (id, territory_id, name, email, password_hash, role)
			VALUES ($1, $2, $3, $4, $5, $6)
			ON CONFLICT (email) DO UPDATE SET 
				territory_id = EXCLUDED.territory_id,
				name = EXCLUDED.name,
				password_hash = EXCLUDED.password_hash,
				role = EXCLUDED.role
			RETURNING id;
		`, rep.ID, rep.TerritoryID, rep.Name, rep.Email, bcryptPasswordHash, rep.Role).Scan(&actualID)
		if err != nil {
			log.Fatalf("Failed to seed staff %s: %v", rep.Email, err)
		}
	}
	// Rebuild territoryRepsMap with actual IDs from the database
	territoryRepsMap = make(map[string][]string)
	rows, err := pgDB.Query(`SELECT id, territory_id FROM staff WHERE role = 'sales_rep'`)
	if err != nil {
		log.Fatalf("Failed to fetch staff: %v", err)
	}
	defer rows.Close()
	for rows.Next() {
		var sID, tID string
		if err := rows.Scan(&sID, &tID); err == nil {
			territoryRepsMap[tID] = append(territoryRepsMap[tID], sID)
		}
	}
	log.Printf("✅ Sales Reps seeded and mapped across territories.")

	// ------------------------------------------------------------------------
	// STEP 3: Seed 100+ Products across categories (PostgreSQL & MongoDB)
	// ------------------------------------------------------------------------
	log.Println("Seeding 100+ FMCG Products...")
	categories := []string{"Sembako", "Minuman Kemasan", "Makanan Ringan", "Bumbu Dapur", "Personal Care"}
	prefixes := map[string]string{
		"Sembako":         "SMB",
		"Minuman Kemasan": "MNM",
		"Makanan Ringan":  "SNK",
		"Bumbu Dapur":     "BMB",
		"Personal Care":   "PC",
	}

	sampleNames := map[string][]string{
		"Sembako": {
			"Minyak Goreng Sania 2L", "Beras Ramos Premium 5kg", "Gula Pasir Gulaku 1kg", "Tepung Terigu Segitiga Biru 1kg",
			"Minyak Goreng Filma 2L", "Beras Pandan Wangi 5kg", "Gula Merah Aren Super 500g", "Garam Beriodium Cap Kapal 250g",
			"Tepung Beras Rose Brand 500g", "Margarin Blue Band Serbaguna 200g", "Minyak Goreng Tropical 2L", "Beras Setra Ramos 10kg",
			"Kacang Hijau Kupas 500g", "Kacang Tanah Kupas 1kg", "Susu Kental Manis Frisian Flag 370g", "Susu Evaporasi Tiga Sapi 500g",
			"Telur Ayam Negeri 1kg Tray", "Bihun Jagung Padamu 300g", "Mie Telur Cap 3 Ayam 200g", "Santan Instan Kara 200ml",
		},
		"Minuman Kemasan": {
			"Teh Botol Sosro Kotak 250ml", "Aqua Air Mineral 600ml", "Le Minerale 600ml", "Teh Pucuk Harum 350ml",
			"Floridina Orange 350ml", "Kopiko Lucky Day 250ml", "Nescafe Can Ice Black 240ml", "Ultra Milk Cokelat 250ml",
			"Ultra Milk Full Cream 1L", "Pocari Sweat Ion Water 500ml", "Good Day Coffee Freeze 30g", "Torabika Cappuccino 25g",
			"Kapal Api Special Mix 10x24g", "Buavita Jambu 250ml", "Nutrisari Jeruk Peras 10s", "Hydro Coco 250ml",
			"Milo Activ-Go Kotak 180ml", "Minute Maid Pulpy Orange 300ml", "You C1000 Orange Water 500ml", "Nu Green Tea 450ml",
		},
		"Makanan Ringan": {
			"Chitato Sapi Panggang 68g", "Lay's Rumput Laut 68g", "Qtela Keripik Singkong 180g", "Taro Net Seaweed 65g",
			"Oreo Vanilla Sandwich 133g", "Roma Biskuit Kelapa 300g", "Tango Wafer Cokelat 130g", "Beng-Beng Wafer Cokelat 20g",
			"Choki-Choki Chocashew 10s", "SilverQueen Almond 62g", "Pocky Chocolate 45g", "Garuda Kacang Kulit 375g",
			"Dua Kelinci Sukro 100g", "Khong Guan Red Biscuit Can 1600g", "Astor Wafer Stick 150g", "Gery Saluut Malkist Keju 110g",
			"Monde Butter Cookies 454g", "Serena Egg Roll 55g", "Kusuka Keripik Singkong 180g", "Piattos Keripik Kentang 75g",
		},
		"Bumbu Dapur": {
			"Kecap Manis Bango 550ml", "Kecap Manis ABC 520ml", "Saori Saus Tiram 270ml", "Royco Rasa Ayam 230g",
			"Masako Rasa Sapi 250g", "Ajinomoto MSG 250g", "Sasa Tepung Bumbu Serbaguna 200g", "Sambal Asli ABC Botol 275ml",
			"Sambal Belibis Botol 340ml", "Ladaku Merica Bubuk 100g", "Desaku Ketumbar Bubuk 50g", "Desaku Kunyit Bubuk 50g",
			"Bamboe Bumbu Rendang 50g", "Bamboe Bumbu Nasi Goreng 40g", "Indofood Bumbu Rawon 45g", "Kobe Tepung Bakwan Kress 200g",
			"Maggi Kaldu Blok 100g", "Kecap Asin Indofood 140ml", "Minyak Wijen ABC 195ml", "Cuka Dapur Belibis 150ml",
		},
		"Personal Care": {
			"Sabun Mandi Lifebuoy Total 10 450ml Refill", "Sabun Mandi Dettol Original 410ml Refill", "Shampoo Pantene Anti Ketombe 290ml",
			"Shampoo Clear Men Cool Sport 300ml", "Pasta Gigi Pepsodent Pencegah Gigi Berlubang 225g", "Pasta Gigi Sensodyne Fresh Mint 100g",
			"Deterjen Rinso Molto Matic 750g", "Deterjen Attack Plus Softener 800g", "Pewangi Pakaian Downy Mystique 650ml Refill",
			"Pelicin Pakaian Kispray Amoris 300ml Refill", "Pembersih Lantai Super Pell Apple 770ml Refill", "Pembersih Piring Sunlight Jeruk Nipis 750ml Refill",
			"Mama Lemon Jeruk Nipis 780ml Refill", "Pembersih Kaca Wipol Karbol Wangi 780ml Refill", "Tissue Paseo Smart 250s",
			"Tissue Nice Facial 200s", "Hand Sanitizer Antis Jeruk Nipis 60ml", "Minyak Telon My Baby Plus 85ml", "Bedak Bayi Cussons Baby 200g", "Sabun Cuci Muka Biore Men Cool Oil Clear 100g",
		},
	}

	type ProductSeed struct {
		ID        string
		SKU       string
		Name      string
		BasePrice float64
		Category  string
	}

	var allProducts []ProductSeed
	// Preserved standard seed products
	allProducts = append(allProducts, ProductSeed{
		ID:        "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
		SKU:       "SKU-MGO-2L",
		Name:      "Minyak Goreng Sania 2L",
		BasePrice: 38000,
		Category:  "Sembako",
	})
	allProducts = append(allProducts, ProductSeed{
		ID:        "d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a45",
		SKU:       "SKU-BRS-5K",
		Name:      "Beras Ramos Premium 5kg",
		BasePrice: 75000,
		Category:  "Sembako",
	})
	allProducts = append(allProducts, ProductSeed{
		ID:        "d2eebc99-9c0b-4ef8-bb6d-6bb9bd380a46",
		SKU:       "SKU-GLA-1K",
		Name:      "Gula Pasir Gulaku 1kg",
		BasePrice: 18000,
		Category:  "Sembako",
	})

	for _, cat := range categories {
		names := sampleNames[cat]
		for i, pName := range names {
			// Skip if already in preserved seeds
			if pName == "Minyak Goreng Sania 2L" || pName == "Beras Ramos Premium 5kg" || pName == "Gula Pasir Gulaku 1kg" {
				continue
			}

			price := float64((rand.Intn(18) + 2) * 5000)
			sku := fmt.Sprintf("SKU-%s-%03d", prefixes[cat], i+1)
			prodID := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(sku)).String()
			allProducts = append(allProducts, ProductSeed{
				ID:        prodID,
				SKU:       sku,
				Name:      pName,
				BasePrice: price,
				Category:  cat,
			})
		}
	}

	// Insert into PostgreSQL product table and update actual ID
	mongoCatalogCol := mongoDB.Collection("product_catalog")
	var mongoCatalogDocs []interface{}

	for idx, p := range allProducts {
		var actualID string
		err := pgDB.QueryRow(`
			INSERT INTO product (id, sku, name, base_price, category, is_active)
			VALUES ($1, $2, $3, $4, $5, TRUE)
			ON CONFLICT (sku) DO UPDATE SET 
				name = EXCLUDED.name,
				base_price = EXCLUDED.base_price,
				category = EXCLUDED.category
			RETURNING id;
		`, p.ID, p.SKU, p.Name, p.BasePrice, p.Category).Scan(&actualID)
		if err != nil {
			log.Fatalf("Failed to seed product %s: %v", p.Name, err)
		}
		allProducts[idx].ID = actualID

		// Prepare MongoDB document
		mongoCatalogDocs = append(mongoCatalogDocs, bson.M{
			"product_id":  actualID,
			"sku":         p.SKU,
			"name":        p.Name,
			"base_price":  p.BasePrice,
			"category":    p.Category,
			"is_active":   true,
			"variants": []bson.M{
				{"name": "Pcs", "price": p.BasePrice, "conversion_factor": 1},
				{"name": "Dus/Karton", "price": p.BasePrice * 11.5, "conversion_factor": 12},
			},
			"active_promos": []bson.M{
				{"name": "Promo Toko Grosir", "discount_percentage": 5.0, "min_qty": 5},
			},
			"synced_at": time.Now().UTC(),
		})
	}

	// Upsert to MongoDB
	for _, doc := range mongoCatalogDocs {
		m := doc.(bson.M)
		_, err := mongoCatalogCol.UpdateOne(
			ctx,
			bson.M{"product_id": m["product_id"]},
			bson.M{"$set": m},
			options.Update().SetUpsert(true),
		)
		if err != nil {
			log.Printf("Warning: failed to upsert product in mongo: %v", err)
		}
	}
	log.Printf("✅ %d Products seeded into PostgreSQL & MongoDB.", len(allProducts))

	// ------------------------------------------------------------------------
	// STEP 4: Seed 1,000+ Stores (100 per territory, distributed across reps)
	// ------------------------------------------------------------------------
	log.Println("Seeding 1,000+ Stores across territories (assigned 1:N to Sales Reps)...")
	storePrefixes := []string{"Toko", "Warung", "Minimarket", "Grosir", "Kios"}
	storeNames := []string{
		"Berkah", "Rejeki", "Makmur", "Barokah", "Sumber Jaya", "Harapan Kita",
		"Lestari", "Abadi", "Sentosa", "Subur", "Sinar Terang", "Maju Bersama",
		"Sejahtera", "Rizki Ilahi", "Bintang Terang", "Mitra Sejati", "Keluarga Bahagia",
	}

	type StoreSeed struct {
		ID                 string
		TerritoryID        string
		AssignedSalesRepID string
		Name               string
		Address            string
		Latitude           float64
		Longitude          float64
		CreditLimit        float64
	}

	var allStores []StoreSeed
	// Preserved default stores
	allStores = append(allStores, StoreSeed{
		ID:                 "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		TerritoryID:        territories[0].ID,
		AssignedSalesRepID: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		Name:               "Toko Berkah Jaya",
		Address:            "Jl. Sukajadi No. 12, Bandung",
		Latitude:           -6.8912,
		Longitude:          107.5982,
		CreditLimit:        50000000,
	})
	allStores = append(allStores, StoreSeed{
		ID:                 "c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a35",
		TerritoryID:        territories[0].ID,
		AssignedSalesRepID: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		Name:               "Toko Sinar Jaya",
		Address:            "Jl. Antapani No. 45, Bandung",
		Latitude:           -6.9147,
		Longitude:          107.6543,
		CreditLimit:        40000000,
	})
	allStores = append(allStores, StoreSeed{
		ID:                 "c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a36",
		TerritoryID:        territories[0].ID,
		AssignedSalesRepID: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		Name:               "Toko Sumber Rejeki",
		Address:            "Jl. A. Yani No. 120, Bandung",
		Latitude:           -6.9175,
		Longitude:          107.6321,
		CreditLimit:        25000000,
	})
	allStores = append(allStores, StoreSeed{
		ID:                 "c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a34",
		TerritoryID:        territories[1].ID,
		AssignedSalesRepID: "b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a26",
		Name:               "Toko Mandiri Sejahtera",
		Address:            "Jl. Raya Cimahi No. 88, Cimahi",
		Latitude:           -6.8821,
		Longitude:          107.5432,
		CreditLimit:        35000000,
	})

	// Generate 100 stores for each of the 10 territories (= 1,000 stores)
	for tIdx, t := range territories {
		repsInTerritory := territoryRepsMap[t.ID]
		if len(repsInTerritory) == 0 {
			continue
		}

		// Centroid for territory coordinates
		baseLat := -6.85 - float64(tIdx)*0.03
		baseLng := 107.55 + float64(tIdx)*0.04

		for s := 1; s <= 100; s++ {
			assignedRep := repsInTerritory[(s-1)%len(repsInTerritory)]
			prefix := storePrefixes[rand.Intn(len(storePrefixes))]
			nameKey := storeNames[rand.Intn(len(storeNames))]
			storeName := fmt.Sprintf("%s %s #%d-%d", prefix, nameKey, tIdx+1, s)
			address := fmt.Sprintf("Jl. Raya %s No. %d, %s", nameKey, s*3, t.Name)

			// Jitter coordinates within realistic territory radius (~5km)
			jitterLat := (rand.Float64() - 0.5) * 0.05
			jitterLng := (rand.Float64() - 0.5) * 0.05
			creditLimit := float64((rand.Intn(15) + 3) * 5000000)

			storeID := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(fmt.Sprintf("store-%s-%d", t.ID, s))).String()
			allStores = append(allStores, StoreSeed{
				ID:                 storeID,
				TerritoryID:        t.ID,
				AssignedSalesRepID: assignedRep,
				Name:               storeName,
				Address:            address,
				Latitude:           baseLat + jitterLat,
				Longitude:          baseLng + jitterLng,
				CreditLimit:        creditLimit,
			})
		}
	}

	// Bulk insert stores in chunks of 250 for speed
	chunkSize := 250
	for i := 0; i < len(allStores); i += chunkSize {
		end := i + chunkSize
		if end > len(allStores) {
			end = len(allStores)
		}
		chunk := allStores[i:end]

		var valPlaceholders []string
		var valArgs []interface{}
		argIdx := 1

		for _, st := range chunk {
			valPlaceholders = append(valPlaceholders, fmt.Sprintf("($%d, $%d, $%d, $%d, $%d, $%d, $%d, $%d, NOW())",
				argIdx, argIdx+1, argIdx+2, argIdx+3, argIdx+4, argIdx+5, argIdx+6, argIdx+7))
			valArgs = append(valArgs, st.ID, st.TerritoryID, st.AssignedSalesRepID, st.Name, st.Address, st.Latitude, st.Longitude, st.CreditLimit)
			argIdx += 8
		}

		query := fmt.Sprintf(`
			INSERT INTO store (id, territory_id, assigned_sales_rep_id, name, address, latitude, longitude, credit_limit, created_at)
			VALUES %s
			ON CONFLICT (id) DO UPDATE SET
				territory_id = EXCLUDED.territory_id,
				assigned_sales_rep_id = EXCLUDED.assigned_sales_rep_id,
				name = EXCLUDED.name,
				address = EXCLUDED.address,
				latitude = EXCLUDED.latitude,
				longitude = EXCLUDED.longitude,
				credit_limit = EXCLUDED.credit_limit;
		`, strings.Join(valPlaceholders, ", "))

		_, err := pgDB.Exec(query, valArgs...)
		if err != nil {
			log.Fatalf("Failed bulk inserting stores chunk [%d:%d]: %v", i, end, err)
		}
	}
	log.Printf("✅ %d Stores seeded across 10 Territories.", len(allStores))

	// ------------------------------------------------------------------------
	// STEP 5: Seed Warehouses & Stock for 100+ Products
	// ------------------------------------------------------------------------
	log.Println("Seeding Warehouses and Stock levels...")
	type WarehouseSeed struct {
		ID          string
		TerritoryID string
		Name        string
	}

	warehouses := []WarehouseSeed{
		{ID: "e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a51", TerritoryID: territories[0].ID, Name: "Gudang Utama Bandung Timur"},
		{ID: "e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a52", TerritoryID: territories[1].ID, Name: "Gudang Cabang Bandung Barat"},
	}

	// Add warehouses for remaining territories
	for i := 2; i < len(territories); i++ {
		warehouses = append(warehouses, WarehouseSeed{
			ID:          uuid.NewSHA1(uuid.NameSpaceDNS, []byte("warehouse-"+territories[i].ID)).String(),
			TerritoryID: territories[i].ID,
			Name:        fmt.Sprintf("Gudang Distribusi %s", strings.TrimPrefix(territories[i].Name, "Wilayah ")),
		})
	}

	for _, wh := range warehouses {
		_, err := pgDB.Exec(`
			INSERT INTO warehouse (id, territory_id, name, created_at)
			VALUES ($1, $2, $3, NOW())
			ON CONFLICT (id) DO NOTHING;
		`, wh.ID, wh.TerritoryID, wh.Name)
		if err != nil {
			log.Fatalf("Failed to seed warehouse %s: %v", wh.Name, err)
		}
	}

	// Seed stock for all warehouses and all products (10,000 units each)
	log.Println("Allocating stock for all products across warehouses (10,000 units/item)...")
	for _, wh := range warehouses {
		var stockPlaceholders []string
		var stockArgs []interface{}
		argIdx := 1

		for _, prod := range allProducts {
			stockID := uuid.NewSHA1(uuid.NameSpaceDNS, []byte(fmt.Sprintf("stock-%s-%s", wh.ID, prod.ID))).String()
			stockPlaceholders = append(stockPlaceholders, fmt.Sprintf("($%d, $%d, $%d, 10000, NOW(), NOW())",
				argIdx, argIdx+1, argIdx+2))
			stockArgs = append(stockArgs, stockID, wh.ID, prod.ID)
			argIdx += 3
		}

		stockQuery := fmt.Sprintf(`
			INSERT INTO warehouse_stock (id, warehouse_id, product_id, current_stock, created_at, updated_at)
			VALUES %s
			ON CONFLICT (warehouse_id, product_id) DO UPDATE SET 
				current_stock = GREATEST(warehouse_stock.current_stock, 10000);
		`, strings.Join(stockPlaceholders, ", "))

		_, err := pgDB.Exec(stockQuery, stockArgs...)
		if err != nil {
			log.Fatalf("Failed seeding warehouse stock for warehouse %s: %v", wh.Name, err)
		}
	}
	log.Printf("✅ Warehouses and stock allocated for %d products.", len(allProducts))

	log.Println("==========================================================")
	log.Println("🎉 HIGH-SCALE SEEDING COMPLETED SUCCESSFULLY!")
	log.Printf("   • %d Territories\n", len(territories))
	log.Printf("   • %d Sales Reps (passwords: Password123!)\n", len(allReps))
	log.Printf("   • %d FMCG Products (PG + Mongo Catalog)\n", len(allProducts))
	log.Printf("   • %d Stores (100 per territory, 20 per rep)\n", len(allStores))
	log.Printf("   • %d Warehouses with high stock buffers\n", len(warehouses))
	log.Println("==========================================================")
}
