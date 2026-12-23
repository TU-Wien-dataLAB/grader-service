import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { loadString, storeString } from '../../../services/storage.service';

const STORAGE_KEY = 'lastRoute';

export default function RoutePersist(): null {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const savedRoute = loadString(STORAGE_KEY);
    if (savedRoute && location.pathname === '/') {
      navigate(savedRoute, { replace: true });
    }
  }, []);

  useEffect(() => {
    storeString(
      STORAGE_KEY,
      location.pathname + location.search + location.hash
    );
  }, [location]);

  return null;
}
