package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	orderv1 "routeforce/order-service/gen/proto/order/v1"
)

func main() {
	target := "passthrough:///127.0.0.1:50051"
	log.Printf("[Client] Connecting to gRPC server at %s...\n", target)
	conn, err := grpc.NewClient(target, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("[Client] Failed to connect: %v", err)
	}
	defer conn.Close()

	client := orderv1.NewOrderServiceClient(conn)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	log.Println("[Client] Sending CreateOrder request...")
	req := &orderv1.CreateOrderRequest{
		StoreId:    "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
		SalesRepId: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
		Channel:    "field_visit",
		Items: []*orderv1.OrderItemInput{
			{
				ProductId: "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
				Qty:       2,
				Notes:     "Test order Phase 0 via Go test client",
			},
		},
	}

	createRes, err := client.CreateOrder(ctx, req)
	if err != nil {
		log.Fatalf("[Client] CreateOrder failed: %v", err)
	}

	fmt.Println("--------------------------------------------------")
	fmt.Printf("✅ CreateOrder Response Success!\n")
	fmt.Printf("   Order ID : %s\n", createRes.GetOrderId())
	fmt.Printf("   Status   : %s\n", createRes.GetStatus())
	fmt.Println("--------------------------------------------------")

	log.Println("[Client] Fetching created order via GetOrder...")
	getRes, err := client.GetOrder(ctx, &orderv1.GetOrderRequest{OrderId: createRes.GetOrderId()})
	if err != nil {
		log.Fatalf("[Client] GetOrder failed: %v", err)
	}

	fmt.Printf("✅ GetOrder Verification Success!\n")
	fmt.Printf("   Store ID    : %s\n", getRes.GetStoreId())
	fmt.Printf("   Sales Rep ID: %s\n", getRes.GetSalesRepId())
	fmt.Printf("   Channel     : %s\n", getRes.GetChannel())
	fmt.Printf("   Total Amount: Rp %.2f\n", getRes.GetTotalAmount())
	fmt.Printf("   Created At  : %s\n", getRes.GetCreatedAt())
	fmt.Printf("   Items Count : %d item(s)\n", len(getRes.GetItems()))
	for idx, item := range getRes.GetItems() {
		fmt.Printf("     [%d] Product ID: %s | Qty: %d | Price: Rp %.2f\n", idx+1, item.GetProductId(), item.GetQty(), item.GetPriceAtOrder())
	}
	fmt.Println("--------------------------------------------------")
}
