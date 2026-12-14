import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, collectionGroup, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normalizeListingDoc } from "@/lib/normalizeBusiness";
import SearchHeader from "@/components/SearchHeader";
import ListingCard from "@/components/ListingCard";
import MiniSiteStrip from "@/components/MiniSiteStrip";
import { ListingGridSkeleton } from "@/components/ui/ListingSkeletons";

interface AirbnbPlace {
  id: string;
  title: string;
  description: string;
  image: string;
  category: string;
  rating: number;
  price: string;
  location: string;
  phone?: string;
  website?: string;
  isOpen?: boolean;
}


const AirbnbPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [places, setPlaces] = useState<AirbnbPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  
  useEffect(() => {
    const fetchPlaces = async () => {
      try {
        const [topSnap, groupSnap] = await Promise.all([
          getDocs(collection(db, "house_listings")),
          getDocs(collectionGroup(db, "properties")).catch(() => ({ docs: [] }) as any),
        ]);
        const seen = new Set<string>();
        const firebasePlaces: AirbnbPlace[] = [];
        for (const doc of [...topSnap.docs, ...groupSnap.docs]) {
          if (seen.has(doc.id)) continue;
          seen.add(doc.id);
          const n = normalizeListingDoc(doc.id, doc.data());
          firebasePlaces.push({
            id: n.id,
            title: n.title || "Untitled Property",
            description: n.description || "",
            image: n.image || "",
            category: n.category || "Rental",
            rating: Number(n.rating || 0),
            price: typeof n.price === "string" ? n.price : String(n.price || ""),
            location: n.location || "",
            phone: n.phone || "",
            website: (doc.data() as any).website || "",
            isOpen: true,
          } as AirbnbPlace);
        }
        
        setPlaces(firebasePlaces);
      } catch (err) {
        console.error("Failed to fetch house listings:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPlaces();
  }, []);

  const filteredPlaces = places.filter(place =>
    (place.title?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
    (place.description?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
    (place.category?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
    (place.location?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false)
  );

  const handlePlaceClick = (placeId: string) => {
    navigate(`/airbnb/${placeId}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <SearchHeader
        title="Airbnb & Rentals"
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        placeholder="Search rentals..."
      />
      
      <div className="px-4 py-6">
        <MiniSiteStrip types={["shortlet", "hotel"]} title="Serviced shortlets with their own storefront" subtitle="Self check-in, live rates and verified photos." />
        {loading ? (
          <ListingGridSkeleton count={6} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPlaces.map((place) => (
              <ListingCard
                key={place.id}
                {...place}
                location={place.location}
                onClick={() => handlePlaceClick(place.id)}
              />
            ))}
          </div>
        )}
        
        {!loading && filteredPlaces.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              {searchTerm ? "No rentals found matching your search." : "No rentals listed yet."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AirbnbPage;