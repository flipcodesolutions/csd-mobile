import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CreateQuotationScreen } from './CreateQuotationScreen';
import { QuotationsListScreen } from './QuotationsListScreen';

interface SendQuotationScreenProps {
  onOpenDrawer?: () => void;
  initialTab?: 'builder' | 'archive';
  prefilledLeadId?: number;
  route?: any;
  navigation?: any;
}

export const SendQuotationScreen: React.FC<SendQuotationScreenProps> = ({
  onOpenDrawer,
  initialTab = 'archive',
  prefilledLeadId,
  route,
  navigation,
}) => {
  const [activeView, setActiveView] = useState<'builder' | 'archive'>(initialTab);
  const [builderLeadId, setBuilderLeadId] = useState<number | undefined>(
    route?.params?.leadId || prefilledLeadId,
  );

  const effectiveLeadId = route?.params?.leadId || prefilledLeadId;

  useEffect(() => {
    setBuilderLeadId(effectiveLeadId);
    setActiveView(effectiveLeadId ? 'builder' : initialTab);
  }, [effectiveLeadId, initialTab]);

  return (
    <View style={styles.container}>
      {activeView === 'builder' ? (
        <CreateQuotationScreen
          onNavigateToArchive={() => setActiveView('archive')}
          prefilledLeadId={builderLeadId}
        />
      ) : (
        <QuotationsListScreen
          onNavigateToCreate={(leadId?: number) => {
            setBuilderLeadId(leadId);
            setActiveView('builder');
          }}
          onOpenDrawer={onOpenDrawer}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
