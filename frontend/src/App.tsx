import { Navigate, Route, Routes } from 'react-router-dom'

import { RequireAuth } from './auth/RequireAuth'
import { RequireRole } from './auth/RequireRole'
import { KITCHEN_BOARD_PERMISSION, NETWORK_MANAGE_PERMISSION, PRODUCTS_MANAGE_PERMISSION } from './auth/permissions'
import { ManagerBranding } from './branding/BrandingPanel'
import { AppLayout } from './layout/AppLayout'
import { RankScreen } from './bonus/Rank'
import { KitchenLayout } from './layout/KitchenLayout'
import {
  CartScreen,
  CatalogScreen,
  EditProfileScreen,
  HomeScreen,
  LocationsScreen,
  LoginScreen,
  ManageScreen,
  OAuthCallbackScreen,
  OrderStatusScreen,
  ProductScreen,
  ProfileScreen,
  KitchenOrdersScreen,
  OrderBoardScreen,
  StaffHomeScreen,
  PosOrderScreen,
  StaffProductsScreen,
  StaffProductEditScreen,
} from './screens'

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="login" element={<LoginScreen />} />
        <Route path="auth/callback" element={<OAuthCallbackScreen />} />
        <Route element={<RequireAuth />}>
          <Route index element={<HomeScreen />} />
          <Route path="home" element={<HomeScreen />} />
          <Route path="locations" element={<LocationsScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
          <Route path="profile/rank" element={<RankScreen />} />
          <Route path="profile/edit" element={<EditProfileScreen />} />
          <Route path="catalog" element={<CatalogScreen />} />
          <Route path="product/:productId" element={<ProductScreen />} />
          <Route path="cart" element={<CartScreen />} />
          <Route path="order/:orderId" element={<OrderStatusScreen />} />
          <Route path="*" element={<HomeScreen />} />
        </Route>
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<RequireRole permission={KITCHEN_BOARD_PERMISSION} />}>
          <Route path="staff" element={<StaffHomeScreen />} />
          <Route path="staff/pos" element={<PosOrderScreen />} />
          <Route path="staff/products" element={<StaffProductsScreen />} />
          <Route element={<RequireRole permission={PRODUCTS_MANAGE_PERMISSION} />}>
            <Route path="staff/branding" element={<ManagerBranding />} />
            <Route path="staff/products/new" element={<StaffProductEditScreen />} />
            <Route path="staff/products/:productId" element={<StaffProductEditScreen />} />
          </Route>
          <Route element={<RequireRole permission={NETWORK_MANAGE_PERMISSION} />}>
            <Route path="manage" element={<ManageScreen />} />
          </Route>
          <Route path="orders" element={<KitchenLayout />}>
            <Route index element={<Navigate to="new" replace />} />
            <Route path="new" element={<KitchenOrdersScreen statusFilter="NEW" />} />
            <Route path="in-progress" element={<KitchenOrdersScreen statusFilter="IN_PROGRESS" />} />
            <Route path="ready" element={<KitchenOrdersScreen statusFilter="READY" />} />
          </Route>
          <Route path="board/:shopId" element={<OrderBoardScreen />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
