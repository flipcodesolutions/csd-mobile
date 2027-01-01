import React from 'react';
import {
  createDrawerNavigator,
  DrawerContentComponentProps,
} from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';

// Feature Screens
import { DashboardScreen } from '../../features/dashboard/DashboardScreen';
import { SalesExecutiveLeadsScreen } from '../../features/leads/SalesExecutiveLeadsScreen';
import { SalesExecutiveLeadDetailScreen } from '../../features/leads/SalesExecutiveLeadDetailScreen';
import { LeadsScreen } from '../../features/leads/LeadsScreen';
import { CustomerDatesManagerScreen } from '../../features/leads/CustomerDatesManagerScreen';
import { ContactInquiriesScreen } from '../../features/contactInquiries';
import { BrandScreen } from '../../features/masters/BrandScreen';
import { ModelScreen } from '../../features/masters/ModelScreen';
import { VariantScreen } from '../../features/masters/VariantScreen';
import { UpdatePriceScreen } from '../../features/masters/UpdatePriceScreen';
import { ExpenseMasterScreen } from '../../features/masters/ExpenseMasterScreen';
import { InsuranceCompanyScreen } from '../../features/masters/InsuranceCompanyScreen';
import { LeadStatusScreen } from '../../features/masters/LeadStatusScreen';
import { LeadSourceScreen } from '../../features/masters/LeadSourceScreen';
import { UserMasterScreen } from '../../features/masters/UserMasterScreen';
import { FollowUpScreen } from '../../features/followups/FollowUpScreen';
import { CallRecordingsScreen } from '../../features/callRecordings';
import { SendQuotationScreen } from '../../features/quotations/SendQuotationScreen';
import { CreateLeadScreen } from '../../features/leads/CreateLeadScreen';
import { DealsScreen } from '../../features/deals/DealsScreen';
import { DiscountApprovalsScreen } from '../../features/approvals/DiscountApprovalsScreen';
import { PriceApprovalsScreen } from '../../features/approvals/PriceApprovalsScreen';
import { InvoiceApprovalsScreen } from '../../features/approvals/InvoiceApprovalsScreen';
import { StaffPerformanceReportScreen } from '../../features/reports/StaffPerformanceReportScreen';
import { OverdueFollowUpsReportScreen } from '../../features/reports/OverdueFollowUpsReportScreen';
import { InvoiceScreen } from '../../features/invoices/InvoiceScreen';
import { InsuranceRemindersScreen } from '../../features/insurance/InsuranceRemindersScreen';
import { InsuranceRecordsScreen } from '../../features/insurance/InsuranceRecordsScreen';
import { ExpenseDetailsScreen } from '../../features/expenses/ExpenseDetailsScreen';
import { KmLogsScreen, KmLogDetailScreen } from '../../features/kmLogs';
import { ActivityLogsScreen } from '../../features/activityLogs/ActivityLogsScreen';
import { ProfileScreen } from '../../features/auth/ProfileScreen';
import { NotificationsScreen } from '../../features/notifications/NotificationsScreen';
import { PlaceholderScreen } from '../../shared/PlaceholderScreen';
import { BarChart2 } from 'lucide-react-native';

import { useTheme } from '../theme/ThemeContext';
import { CustomDrawerContent, normalizeAppRole } from './CustomDrawerContent';
import { Header } from './Header';

export type RootStackParamList = {
  MainDrawer: undefined;
  LeadDetail: { leadId: number };
  CreateLead: undefined;
  KmLogDetail: { userId: number; userName?: string };
};

export type DrawerParamList = {
  dashboard: undefined;
  'my-leads': undefined;
  leads: undefined;
  'lead-dates': undefined;
  'contact-inquiries': undefined;
  'follow-ups': undefined;
  'km-logs': undefined;
  'call-recordings': undefined;
  'my-call-recordings': undefined;
  'send-quotation': { leadId?: number } | undefined;
  deals: undefined;
  'discount-approvals': undefined;
  'price-approvals': undefined;
  'invoice-approvals': undefined;
  'generate-invoice': undefined;
  'insurance-reminders': undefined;
  'insurance-records': undefined;
  users: undefined;
  'reports-analytics': undefined;
  'staff-performance': undefined;
  'overdue-followups': undefined;
  'expense-details': undefined;
  brand: undefined;
  model: undefined;
  variant: undefined;
  'update-price': undefined;
  'insurance-companies': undefined;
  'expense-master': undefined;
  'lead-status': undefined;
  'lead-source': undefined;
  'activity-logs': undefined;
  notifications: undefined;
  profile: undefined;
};

export const navigationRef = createNavigationContainerRef<any>();

export const navigateFromNotification = (
  screen: string,
  params?: Record<string, any>,
) => {
  if (!navigationRef.isReady()) return;
  if (screen === 'LeadDetail') {
    navigationRef.navigate('LeadDetail', params);
  } else {
    navigationRef.navigate('MainDrawer', { screen, params });
  }
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Drawer = createDrawerNavigator<DrawerParamList>();

interface AppNavigatorProps {
  userRole?: string;
  userEmail?: string;
  onLogout: () => void;
}

const SCREEN_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  'my-leads': 'My Assigned Inquiries',
  leads: 'Inquiries Pipeline',
  'lead-dates': 'Inquiry Dates Manager',
  'contact-inquiries': 'Contact Inquiries',
  'follow-ups': 'Follow-Ups',
  'km-logs': 'Petrol Allowance',
  'call-recordings': 'Call Recordings',
  'my-call-recordings': 'Upload Call Recordings',
  'send-quotation': 'Send Quotation',
  deals: 'Deals & Bookings',
  'discount-approvals': 'Discount Approvals',
  'price-approvals': 'Price Approvals',
  'invoice-approvals': 'Invoice Approvals',
  'generate-invoice': 'Generate Invoice',
  'insurance-reminders': 'Insurance Reminders',
  'insurance-records': 'Insurance Records',
  users: 'Users & Team',
  'reports-analytics': 'Reports & Analytics',
  'staff-performance': 'Staff Performance',
  'overdue-followups': 'Overdue Follow-Ups',
  'expense-details': 'Expense Details',
  brand: 'Brands',
  model: 'Models',
  variant: 'Variants',
  'update-price': 'Update Price',
  'insurance-companies': 'Insurance Companies',
  'expense-master': 'Expense',
  'lead-status': 'Inquiry Status Master',
  'lead-source': 'Inquiry Sources',
  'activity-logs': 'Activity Logs',
  notifications: 'Notifications',
  profile: 'My Profile',
};

function DrawerNavigator({ userRole, userEmail, onLogout }: AppNavigatorProps) {
  const { isDark } = useTheme();
  const normalizedRole = normalizeAppRole(userRole);

  // Task 1: When admin (or Super Admin) logs in, default screen MUST be 'dashboard'
  const isSuperAdminOrAdmin = normalizedRole === 'Super Admin';

  const initialRoute: keyof DrawerParamList = 'dashboard';

  const getScreenTitle = (routeName: string) => {
    if (routeName === 'dashboard') {
      switch (normalizedRole) {
        case 'Sales Executive':
          return 'Sales Dashboard';
        case 'Backoffice':
          return 'Backoffice Dashboard';
        case 'Accountant':
          return 'Accounts Dashboard';
        case 'Sales Manager':
        case 'Super Admin':
        default:
          return 'Dashboard';
      }
    }
    if (routeName === 'variant') {
      if (normalizedRole === 'Sales Executive') return 'Variants & Prices';
      if (normalizedRole === 'Backoffice') return 'Variants & Pricing';
      return 'Variants';
    }
    if (routeName === 'reports-analytics' && normalizedRole === 'Accountant') {
      return 'Financial Reports';
    }
    if (routeName === 'expense-master' && normalizedRole === 'Accountant') {
      return 'Expense Master';
    }
    return SCREEN_TITLES[routeName] || 'CarCRM';
  };

  return (
    <Drawer.Navigator
      initialRouteName={initialRoute}
      drawerContent={(props: DrawerContentComponentProps) => (
        <CustomDrawerContent
          {...props}
          userRole={normalizedRole}
          userEmail={userEmail}
          onLogout={onLogout}
        />
      )}
      screenOptions={({ route, navigation }) => {
        const title = getScreenTitle(route.name);

        return {
          headerShown: true,
          header: () => (
            <Header
              title={title}
              onOpenDrawer={() => navigation.openDrawer()}
              onOpenNotifications={() => navigation.navigate('notifications')}
              userRole={userRole}
            />
          ),
          drawerType: 'front',
          swipeEdgeWidth: 80,
          drawerStyle: {
            width: 300,
            backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
          },
        };
      }}
    >
      <Drawer.Screen name="dashboard">
        {({ navigation }) => (
          <DashboardScreen
            userRole={userRole || 'Super Admin'}
            onNavigate={(screen, params) =>
              (navigation as any).navigate(screen, params)
            }
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="my-leads">
        {({ navigation }) => (
          <SalesExecutiveLeadsScreen
            userRole={userRole}
            onSelectLead={leadId => {
              (navigation.getParent() as any)?.navigate('LeadDetail', {
                leadId,
              });
            }}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="leads">
        {({ navigation, route }) => (
          <LeadsScreen
            navigation={navigation}
            route={route}
            userRole={userRole}
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="lead-dates">
        {({ navigation }) => (
          <CustomerDatesManagerScreen
            navigation={navigation}
            onOpenDrawer={() => (navigation as any).openDrawer()}
            userRole={userRole}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="contact-inquiries">
        {({ navigation }) => (
          <ContactInquiriesScreen
            navigation={navigation}
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="follow-ups">
        {({ navigation, route }) => (
          <FollowUpScreen
            navigation={navigation}
            route={route}
            onOpenDrawer={() => (navigation as any).openDrawer()}
            onNavigateToQuotation={leadId => {
              (navigation as any).navigate('send-quotation', { leadId });
            }}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="km-logs">
        {({ navigation }) => (
          <KmLogsScreen navigation={navigation} userRole={userRole} />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="call-recordings">
        {({ navigation }) => (
          <CallRecordingsScreen
            userRole={userRole}
            onNavigateToFollowUps={() => (navigation as any).navigate('follow-ups')}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="my-call-recordings">
        {({ navigation }) => (
          <CallRecordingsScreen
            userRole={userRole}
            forceSelfMode
            onNavigateToFollowUps={() => (navigation as any).navigate('follow-ups')}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="send-quotation">
        {({ navigation, route }) => (
          <SendQuotationScreen
            navigation={navigation}
            route={route}
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="deals" component={DealsScreen} />
      <Drawer.Screen name="discount-approvals" component={DiscountApprovalsScreen} />
      <Drawer.Screen name="price-approvals" component={PriceApprovalsScreen} />
      <Drawer.Screen name="invoice-approvals" component={InvoiceApprovalsScreen} />
      <Drawer.Screen name="generate-invoice" component={InvoiceScreen} />
      <Drawer.Screen
        name="insurance-reminders"
        component={InsuranceRemindersScreen}
      />
      <Drawer.Screen
        name="insurance-records"
        component={InsuranceRecordsScreen}
      />

      <Drawer.Screen name="brand">
        {({ navigation }) => (
          <BrandScreen onOpenDrawer={() => (navigation as any).openDrawer()} />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="model">
        {({ navigation }) => (
          <ModelScreen onOpenDrawer={() => (navigation as any).openDrawer()} />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="variant">
        {({ navigation }) => (
          <VariantScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="update-price">
        {({ navigation }) => (
          <UpdatePriceScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
            onNavigateQuotation={() => (navigation as any).navigate('leads')}
          />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="expense-master">
        {({ navigation }) => (
          <ExpenseMasterScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="lead-status" component={LeadStatusScreen} />
      <Drawer.Screen name="lead-source">
        {({ navigation }) => (
          <LeadSourceScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>
      <Drawer.Screen name="users" component={UserMasterScreen} />

      <Drawer.Screen
        name="staff-performance"
        component={StaffPerformanceReportScreen}
      />
      <Drawer.Screen
        name="overdue-followups"
        component={OverdueFollowUpsReportScreen}
      />

      {/* Web Reference Parity - Placeholder Screens for Modules Under Mobile Development */}
      <Drawer.Screen name="reports-analytics">
        {({ navigation }) => (
          <PlaceholderScreen
            title="Reports & Analytics"
            category="BUSINESS INTELLIGENCE"
            icon={BarChart2}
            description="Comprehensive business reports, sales KPIs, executive performance, and conversion analytics."
            onOpenDrawer={() => (navigation as any).openDrawer()}
            onNavigateHome={() => (navigation as any).navigate('dashboard')}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="expense-details">
        {({ navigation }) => (
          <ExpenseDetailsScreen
            navigation={navigation}
            onOpenDrawer={() => (navigation as any).openDrawer()}
            userRole={userRole}
            loggedInUserName={
              userEmail ? userEmail.split('@')[0] : 'Admin User'
            }
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="insurance-companies">
        {({ navigation }) => (
          <InsuranceCompanyScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="activity-logs">
        {({ navigation }) => (
          <ActivityLogsScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
          />
        )}
      </Drawer.Screen>

      <Drawer.Screen name="notifications" component={NotificationsScreen} />

      <Drawer.Screen name="profile">
        {({ navigation }) => (
          <ProfileScreen
            onOpenDrawer={() => (navigation as any).openDrawer()}
            onLogout={onLogout}
          />
        )}
      </Drawer.Screen>
    </Drawer.Navigator>
  );
}

export function AppNavigator({
  userRole,
  userEmail,
  onLogout,
}: AppNavigatorProps) {
  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="MainDrawer">
          {() => (
            <DrawerNavigator
              key={`drawer-${userRole || 'admin'}`}
              userRole={userRole}
              userEmail={userEmail}
              onLogout={onLogout}
            />
          )}
        </Stack.Screen>

        <Stack.Screen
          name="LeadDetail"
          options={({ navigation }) => ({
            headerShown: true,
            header: () => (
              <Header
                title="Lead Details & 360°"
                showBackButton
                onBack={() => navigation.goBack()}
                userRole={userRole}
              />
            ),
          })}
        >
          {({ route, navigation }) => (
            <SalesExecutiveLeadDetailScreen
              leadId={route.params?.leadId}
              onBack={() => navigation.goBack()}
              userRole={userRole}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="CreateLead" options={{ headerShown: false }}>
          {({ route, navigation }) => (
            <CreateLeadScreen
              route={route}
              navigation={navigation}
              onBack={() => navigation.goBack()}
              onSuccess={() => navigation.goBack()}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="KmLogDetail" options={{ headerShown: false }}>
          {({ route, navigation }) => (
            <KmLogDetailScreen route={route as any} navigation={navigation} />
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}
