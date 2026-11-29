import React from 'react';
import { View } from 'react-native';
import { PageHeader, ProfileSettings } from '../../../src/components/common';
import { Product } from '../../../src/constants/colors';

export default function StudentProfileScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: Product.bg }}>
      <PageHeader title="My profile & settings" fallbackHref="/student/more" />
      <ProfileSettings showStudentFields />
    </View>
  );
}
